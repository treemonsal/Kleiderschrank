import { drawScaled, readPixels } from './image'
import type { PhotoPixels } from './photo-color'
import type { packshotPixels } from './packshot'

type Piece = ReturnType<typeof packshotPixels>

/** Takes a second on a slow phone, so it runs beside the page. */
function inBackground(pixels: PhotoPixels): Promise<Piece> {
  return new Promise<Piece>((resolve, reject) => {
    const worker = new Worker(
      new URL('./packshot-worker.ts', import.meta.url),
      { type: 'module' },
    )
    const finish = (settle: () => void) => {
      worker.terminate()
      settle()
    }
    worker.onmessage = (event: MessageEvent<Piece>) =>
      finish(() => resolve(event.data))
    worker.onerror = () => finish(() => reject(new Error('Worker')))
    worker.postMessage(pixels)
  })
}

async function pixelsOnWhite(photo: Blob, max: number): Promise<PhotoPixels> {
  const image = await createImageBitmap(photo)
  const pixels = readPixels(drawScaled(image, max, '#fff'))
  image.close()
  return pixels
}

/** The piece alone, trimmed and centred, or nothing for any other photo. */
export async function packshotCutout(
  photo: Blob,
  max = 1024,
): Promise<Blob | undefined> {
  try {
    const pixels = await pixelsOnWhite(photo, max)
    // Without workers the page does the work itself.
    const piece = await inBackground(pixels).catch(async () =>
      (await import('./packshot')).packshotPixels(pixels),
    )
    if (!piece) return undefined
    const canvas = document.createElement('canvas')
    canvas.width = piece.width
    canvas.height = piece.height
    canvas
      .getContext('2d')
      ?.putImageData(new ImageData(piece.data, piece.width, piece.height), 0, 0)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    )
    return blob ?? undefined
  } catch {
    // An unreadable image simply keeps its photo.
    return undefined
  }
}

/** Whether a photo can be cut out like that; a tiny copy is enough to tell. */
export async function isPackshot(photo: Blob): Promise<boolean> {
  const pixels = await pixelsOnWhite(photo, 160)
  return !!(await import('./packshot')).cutPackshot(pixels)
}
