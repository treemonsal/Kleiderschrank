import { openImage } from './image'

/** Own profile pictures: a small square JPEG stored as a data URL. */
export const AVATAR_PREFIX = 'data:image/jpeg;base64,'
/** Generous for 256 × 256 pixels; keeps backups and the sync small. */
export const AVATAR_MAX_LENGTH = 200_000

export function isAvatar(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith(AVATAR_PREFIX) &&
    value.length <= AVATAR_MAX_LENGTH &&
    /^[A-Za-z0-9+/]+=*$/.test(value.slice(AVATAR_PREFIX.length))
  )
}

/** Crops the middle square of a photo and scales it to 256 pixels. */
export async function makeAvatar(file: Blob, size = 256): Promise<string> {
  const image = await openImage(file, 'Dieses Bild lässt sich nicht öffnen.')
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Dieses Bild lässt sich nicht verarbeiten.')
  const left = (image.width - side) / 2
  const top = (image.height - side) / 2
  context.drawImage(image, left, top, side, side, 0, 0, size, size)
  for (const quality of [0.85, 0.7, 0.5]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (isAvatar(data)) return data
  }
  throw new Error('Dieses Bild ist zu gross.')
}
