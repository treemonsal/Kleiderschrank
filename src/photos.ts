import { drawScaled, openImage } from './image'

export const MAX_PHOTO_BYTES = 20 * 1024 * 1024
export async function validateBackupPhotos(
  items: { photo?: Blob; cutout?: Blob }[],
): Promise<void> {
  for (const photo of items.flatMap((item) => [item.photo, item.cutout])) {
    if (photo)
      await openImage(
        photo,
        'Ein Foto in der Sicherung ist beschädigt. Es wurde nichts verändert.',
      )
  }
}
export async function preparePhoto(file: File): Promise<Blob> {
  if (file.size > MAX_PHOTO_BYTES)
    throw new Error(
      'Das Foto ist grösser als 20 MB. Bitte wähle ein kleineres Bild.',
    )
  if (!file.type.startsWith('image/'))
    throw new Error('Bitte wähle eine Bilddatei aus.')
  return scaledJpeg(file, 1600, 0.86)
}
/** A smaller copy to send; the photo itself when it cannot get smaller. */
export async function shrinkPhoto(photo: Blob, max: number): Promise<Blob> {
  if (typeof document === 'undefined') return photo
  try {
    const small = await scaledJpeg(photo, max, 0.86)
    return small.size < photo.size ? small : photo
  } catch {
    return photo
  }
}
async function scaledJpeg(
  file: Blob,
  max: number,
  quality: number,
): Promise<Blob> {
  const image = await openImage(
    file,
    'Dieses Bildformat kann der Browser nicht öffnen. Bitte verwende ein JPEG-, PNG- oder WebP-Foto.',
  )
  const { canvas } = drawScaled(image, max, '#ffffff')
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error('Das Foto konnte nicht verarbeitet werden.')),
      'image/jpeg',
      quality,
    ),
  )
}
export function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () =>
      reject(new Error('Ein Foto konnte nicht gelesen werden.'))
    reader.readAsDataURL(blob)
  })
}
