/**
 * PNG Blob to 8-bit RGBA pixels for the Self_Check (create-label task 20.2, Requirement 16.1).
 *
 * `createImageBitmap` with no colour-space conversion and no premultiplied alpha, drawn at the
 * bitmap's own size with smoothing off, then `getImageData`. The Marked_Label has no alpha, so the
 * RGB values arrive unchanged. Uses an OffscreenCanvas when the browser has one, else a <canvas>.
 * Known risk (design.md): fingerprinting protection can add noise to `getImageData`; the
 * Self_Check then fails and the Create_Screen retries.
 */
import type { RgbaFrame } from '../../reader/types'

type Ctx2d = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

function context2d(width: number, height: number): Ctx2d {
  const opts: CanvasRenderingContext2DSettings = { willReadFrequently: true }
  if (typeof OffscreenCanvas !== 'undefined') {
    const ctx = new OffscreenCanvas(width, height).getContext('2d', opts)
    if (ctx) return ctx
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', opts)
  if (!ctx) throw new Error('canvas 2d context is not available')
  return ctx
}

export async function decodePng(png: Blob): Promise<RgbaFrame> {
  const bitmap = await createImageBitmap(png, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  try {
    const { width, height } = bitmap
    const ctx = context2d(width, height)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(bitmap, 0, 0)
    const image = ctx.getImageData(0, 0, width, height)
    return { width: image.width, height: image.height, data: image.data }
  } finally {
    bitmap.close()
  }
}
