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

async function readPixels(
  photo: Blob,
  max: number,
): Promise<PhotoPixels | undefined> {
  const image = await createImageBitmap(photo)
  const scale = Math.min(1, max / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return undefined
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const { data, width, height } = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  )
  return { data, width, height }
}

/** The piece alone, trimmed and centred, or nothing for any other photo. */
export async function packshotCutout(
  photo: Blob,
  max = 1024,
): Promise<Blob | undefined> {
  try {
    const pixels = await readPixels(photo, max)
    if (!pixels) return undefined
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
  const pixels = await readPixels(photo, 160)
  return !!pixels && !!(await import('./packshot')).cutPackshot(pixels)
}
