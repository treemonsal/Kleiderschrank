/** Opens a picture; `failure` is what the person reads when that fails. */
export async function openImage(
  photo: Blob,
  failure: string,
): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(photo)
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image()
      const fail = () => reject(new Error(failure))
      image.onload = () =>
        image.naturalWidth && image.naturalHeight ? resolve(image) : fail()
      image.onerror = fail
      image.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The picture on a canvas of its own, the longer side at most `max` pixels. */
export function drawScaled(
  image: HTMLImageElement | ImageBitmap,
  max: number,
  background?: string,
): CanvasRenderingContext2D {
  const scale = Math.min(1, max / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context)
    throw new Error(
      'Die Bildverarbeitung ist in diesem Browser nicht verfügbar.',
    )
  if (background) {
    context.fillStyle = background
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return context
}

/** All pixels of a canvas. */
export const readPixels = (context: CanvasRenderingContext2D): ImageData =>
  context.getImageData(0, 0, context.canvas.width, context.canvas.height)
