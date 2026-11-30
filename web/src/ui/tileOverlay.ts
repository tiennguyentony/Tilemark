/**
 * Tile outline over the camera view (web-ui spec task 2.4, Requirements 3.7, 3.8).
 *
 * A canvas laid over the <video> draws one quadrilateral from `ReadDetail.tileCorners`
 * (frame pixels of the frame the reader worked on, `ReadDetail.frameSize`), mapped to the
 * video box the browser shows with `object-fit: cover`. Two styles (A-Handoff "Tile outline"):
 * - candidate: 2 px dashed --tm-bg at 70 %, no ID;
 * - confirmed: 2 px --tm-accent, plus an `ID nnnn` tag in --tm-on-accent on an accent fill.
 *
 * The mapping and the tag placement are pure. `createTileOverlay` reads the colours and fonts
 * from the CSS variables in tokens.css, so nothing here hard-codes a colour.
 */

export type Point = readonly [number, number]
export type Quad = readonly [Point, Point, Point, Point]
export interface Size {
  readonly width: number
  readonly height: number
}

export interface CoverTransform {
  readonly scale: number
  readonly dx: number
  readonly dy: number
}

/**
 * The transform `object-fit: cover` applies to a `frame`-sized image in a `box`: scale so the
 * frame covers the box, centred, with the overflow cropped equally on both sides.
 */
export function coverTransform(frame: Size, box: Size): CoverTransform {
  if (!(frame.width > 0 && frame.height > 0 && box.width > 0 && box.height > 0)) {
    throw new RangeError(`coverTransform: sizes must be positive, got ${frame.width}x${frame.height} in ${box.width}x${box.height}`)
  }
  const scale = Math.max(box.width / frame.width, box.height / frame.height)
  return {
    scale,
    dx: (box.width - frame.width * scale) / 2,
    dy: (box.height - frame.height * scale) / 2,
  }
}

export function mapPoint([x, y]: Point, t: CoverTransform): Point {
  return [x * t.scale + t.dx, y * t.scale + t.dy]
}

/** A quad in frame pixels mapped to box pixels. */
export function mapQuad(quad: Quad, frame: Size, box: Size): Quad {
  const t = coverTransform(frame, box)
  return quad.map((p) => mapPoint(p, t)) as unknown as Quad
}

export interface TagBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * Where the ID tag goes: left-aligned with the outline's left-most top corner, just above the
 * outline's top edge (2 px gap, as in A-Scan-Confirmed). Below the outline if it would leave the
 * top of the box; kept inside the box horizontally.
 */
export function tagPlacement(quad: Quad, tag: Size, box: Size, gap = 2): TagBox {
  const ys = quad.map((p) => p[1])
  const top = Math.min(...ys)
  const bottom = Math.max(...ys)
  let x = Math.min(quad[0][0], quad[3][0])
  x = Math.max(0, Math.min(x, box.width - tag.width))
  let y = top - gap - tag.height
  if (y < 0) y = Math.min(bottom + gap, box.height - tag.height)
  return { x, y, width: tag.width, height: tag.height }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

export type OutlineStyle = 'candidate' | 'confirmed'

export interface OutlineSpec {
  readonly style: OutlineStyle
  /** Corners in the reader's frame pixels. */
  readonly quad: Quad
  /** The reader's frame size (`ReadDetail.frameSize`). */
  readonly frame: Size
  /** The confirmed ID, for the tag. */
  readonly id?: number
}

export interface OverlayColours {
  readonly candidate: string
  readonly accent: string
  readonly onAccent: string
  readonly fontMono: string
}

/** The minimal 2D context the drawing uses, so a test can pass a recorder. */
export type Ctx2D = Pick<
  CanvasRenderingContext2D,
  | 'clearRect' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'stroke' | 'fillRect' | 'fillText'
  | 'setLineDash' | 'setTransform' | 'measureText'
> & {
  strokeStyle: CanvasRenderingContext2D['strokeStyle']
  fillStyle: CanvasRenderingContext2D['fillStyle']
  lineWidth: number
  globalAlpha: number
  font: string
  textBaseline: CanvasTextBaseline
  lineJoin: CanvasLineJoin
}

/** Tag metrics: 20 px tall, 6 px side padding, mono 12 px weight 500 (A-Handoff). */
const TAG_HEIGHT = 20
const TAG_PAD = 6
const LINE = 2
const DASH: readonly number[] = [6, 4]

/** Draw one outline (and tag) on a context already scaled to CSS pixels. */
export function drawOutline(ctx: Ctx2D, spec: OutlineSpec, box: Size, colours: OverlayColours): void {
  const q = mapQuad(spec.quad, spec.frame, box)
  ctx.lineWidth = LINE
  ctx.lineJoin = 'miter'
  if (spec.style === 'candidate') {
    ctx.globalAlpha = 0.7
    ctx.strokeStyle = colours.candidate
    ctx.setLineDash([...DASH])
  } else {
    ctx.globalAlpha = 1
    ctx.strokeStyle = colours.accent
    ctx.setLineDash([])
  }
  ctx.beginPath()
  ctx.moveTo(q[0][0], q[0][1])
  for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1])
  ctx.closePath()
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.setLineDash([])
  if (spec.style === 'confirmed' && spec.id !== undefined) {
    const text = `ID ${spec.id}`
    ctx.font = `500 12px ${colours.fontMono}`
    const width = Math.ceil(ctx.measureText(text).width) + 2 * TAG_PAD
    const tag = tagPlacement(q, { width, height: TAG_HEIGHT }, box)
    ctx.fillStyle = colours.accent
    ctx.fillRect(tag.x, tag.y, tag.width, tag.height)
    ctx.fillStyle = colours.onAccent
    ctx.textBaseline = 'middle'
    ctx.fillText(text, tag.x + TAG_PAD, tag.y + TAG_HEIGHT / 2)
  }
}

export interface TileOverlay {
  /** Draw one outline, replacing whatever was drawn. */
  show(spec: OutlineSpec): void
  /** Remove the outline. */
  clear(): void
}

/**
 * The overlay canvas over `video`. It follows the video's CSS box and the device pixel ratio,
 * and sets `data-state` to the outline style (or "none"), so the page can fade the confirmed
 * outline in with CSS inside prefers-reduced-motion: no-preference.
 */
export function createTileOverlay(canvas: HTMLCanvasElement, video: HTMLVideoElement): TileOverlay {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('tile overlay: no 2D canvas context')
  const css = getComputedStyle(canvas)
  const colours: OverlayColours = {
    candidate: css.getPropertyValue('--tm-bg').trim(),
    accent: css.getPropertyValue('--tm-accent').trim(),
    onAccent: css.getPropertyValue('--tm-on-accent').trim(),
    fontMono: css.getPropertyValue('--tm-font-mono').trim() || 'monospace',
  }
  let last: OutlineSpec | null = null

  function boxSize(): Size {
    const r = video.getBoundingClientRect()
    return { width: r.width, height: r.height }
  }

  function resize(box: Size) {
    const dpr = globalThis.devicePixelRatio || 1
    const w = Math.round(box.width * dpr)
    const h = Math.round(box.height * dpr)
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  function paint() {
    const box = boxSize()
    if (box.width <= 0 || box.height <= 0) return
    resize(box)
    ctx!.clearRect(0, 0, box.width, box.height)
    if (last) drawOutline(ctx!, last, box, colours)
  }

  globalThis.addEventListener?.('resize', () => paint())

  return {
    show(spec) {
      last = spec
      canvas.dataset.state = spec.style
      paint()
    },
    clear() {
      last = null
      canvas.dataset.state = 'none'
      paint()
    },
  }
}
