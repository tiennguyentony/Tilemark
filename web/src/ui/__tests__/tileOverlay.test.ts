// Tile overlay mapping (web-ui spec task 2.4, Requirements 3.7, 3.8).
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { coverTransform, drawOutline, mapPoint, mapQuad, tagPlacement, type Ctx2D, type Quad } from '../tileOverlay'

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6)

describe('coverTransform (object-fit: cover)', () => {
  it('portrait phone screen, landscape-shaped frame: height fits, width is cropped', () => {
    // 640 x 480 frame in a 390 x 844 box: scale = 844 / 480.
    const t = coverTransform({ width: 640, height: 480 }, { width: 390, height: 844 })
    close(t.scale, 844 / 480)
    close(t.dy, 0)
    close(t.dx, (390 - 640 * (844 / 480)) / 2)
    expect(t.dx).toBeLessThan(0)
  })

  it('portrait frame on a portrait screen: width fits, top and bottom cropped', () => {
    // 1080 x 1920 frame (9:16) in a 390 x 844 box (narrower than 9:16): height fits.
    const t = coverTransform({ width: 1080, height: 1920 }, { width: 390, height: 844 })
    close(t.scale, 844 / 1920)
    close(t.dy, 0)
    expect(t.dx).toBeLessThan(0)
    // 1080 x 1920 in a 400 x 600 box (wider than 9:16): width fits.
    const u = coverTransform({ width: 1080, height: 1920 }, { width: 400, height: 600 })
    close(u.scale, 400 / 1080)
    close(u.dx, 0)
    expect(u.dy).toBeLessThan(0)
  })

  it('landscape laptop: 1280 x 720 frame in a 1280 x 800 box', () => {
    const t = coverTransform({ width: 1280, height: 720 }, { width: 1280, height: 800 })
    close(t.scale, 800 / 720)
    close(t.dy, 0)
    close(t.dx, (1280 - 1280 * (800 / 720)) / 2)
  })

  it('the frame centre maps to the box centre and the box is covered', () => {
    const size = fc.integer({ min: 1, max: 4000 })
    fc.assert(
      fc.property(size, size, size, size, (fw, fh, bw, bh) => {
        const t = coverTransform({ width: fw, height: fh }, { width: bw, height: bh })
        const [cx, cy] = mapPoint([fw / 2, fh / 2], t)
        expect(Math.abs(cx - bw / 2)).toBeLessThan(1e-6 * Math.max(bw, 1) + 1e-9)
        expect(Math.abs(cy - bh / 2)).toBeLessThan(1e-6 * Math.max(bh, 1) + 1e-9)
        // Covered: the mapped frame contains the box.
        const [x0, y0] = mapPoint([0, 0], t)
        const [x1, y1] = mapPoint([fw, fh], t)
        expect(x0).toBeLessThanOrEqual(1e-6)
        expect(y0).toBeLessThanOrEqual(1e-6)
        expect(x1).toBeGreaterThanOrEqual(bw - 1e-6 * bw)
        expect(y1).toBeGreaterThanOrEqual(bh - 1e-6 * bh)
        // One side fits exactly.
        expect(Math.min(Math.abs(t.dx), Math.abs(t.dy))).toBeLessThan(1e-6 * Math.max(bw, bh))
      }),
    )
  })

  it('rejects empty sizes', () => {
    expect(() => coverTransform({ width: 0, height: 1 }, { width: 1, height: 1 })).toThrow(RangeError)
  })
})

describe('mapQuad', () => {
  it('maps each corner with the same transform', () => {
    const quad: Quad = [[100, 100], [200, 100], [200, 200], [100, 200]]
    const frame = { width: 640, height: 480 }
    const box = { width: 390, height: 844 }
    const t = coverTransform(frame, box)
    expect(mapQuad(quad, frame, box)).toEqual(quad.map((p) => mapPoint(p, t)))
  })
})

describe('tagPlacement', () => {
  const quad: Quad = [[70, 112], [146, 112], [146, 188], [70, 188]]
  it('sits 2 px above the outline, left-aligned (A-Scan-Confirmed)', () => {
    expect(tagPlacement(quad, { width: 60, height: 20 }, { width: 390, height: 844 })).toEqual({ x: 70, y: 90, width: 60, height: 20 })
  })
  it('goes below the outline when there is no room above, and stays inside the box', () => {
    const high: Quad = [[380, 5], [420, 5], [420, 60], [380, 60]]
    expect(tagPlacement(high, { width: 60, height: 20 }, { width: 390, height: 844 })).toEqual({ x: 330, y: 62, width: 60, height: 20 })
  })
})

describe('drawOutline', () => {
  function recorder() {
    const calls: string[] = []
    const ctx = {
      strokeStyle: '', fillStyle: '', lineWidth: 0, globalAlpha: 1, font: '', textBaseline: 'alphabetic', lineJoin: 'miter',
      clearRect: () => calls.push('clear'),
      beginPath: () => calls.push('begin'),
      moveTo: (x: number, y: number) => calls.push(`move ${x},${y}`),
      lineTo: (x: number, y: number) => calls.push(`line ${x},${y}`),
      closePath: () => calls.push('close'),
      stroke() { calls.push(`stroke ${ctx.strokeStyle} ${ctx.lineWidth} a${ctx.globalAlpha}`) },
      fillRect() { calls.push(`fillRect ${ctx.fillStyle}`) },
      fillText(t: string) { calls.push(`text ${t} ${ctx.fillStyle}`) },
      setLineDash: (d: number[]) => calls.push(`dash ${d.join(',')}`),
      setTransform: () => {},
      measureText: (t: string) => ({ width: t.length * 7 }) as TextMetrics,
    }
    return { ctx: ctx as unknown as Ctx2D, calls }
  }
  const colours = { candidate: 'BG', accent: 'ACC', onAccent: 'ON', fontMono: 'mono' }
  const spec = { quad: [[0, 0], [10, 0], [10, 10], [0, 10]] as Quad, frame: { width: 100, height: 100 } }
  const box = { width: 100, height: 100 }

  it('candidate: dashed --tm-bg at 70 %, no tag', () => {
    const { ctx, calls } = recorder()
    drawOutline(ctx, { ...spec, style: 'candidate', id: 1001 }, box, colours)
    expect(calls).toContain('dash 6,4')
    expect(calls).toContain('stroke BG 2 a0.7')
    expect(calls.some((c) => c.startsWith('text'))).toBe(false)
  })

  it('confirmed: solid accent with an ID tag', () => {
    const { ctx, calls } = recorder()
    drawOutline(ctx, { ...spec, style: 'confirmed', id: 1001 }, box, colours)
    expect(calls).toContain('stroke ACC 2 a1')
    expect(calls).toContain('fillRect ACC')
    expect(calls).toContain('text ID 1001 ON')
  })
})
