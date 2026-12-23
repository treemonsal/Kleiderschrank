/* Counts the pixels of a shop photo away from the page, which stays smooth. */
import type { PhotoPixels } from './photo-color'
import { packshotPixels } from './packshot'

self.onmessage = (event: MessageEvent<PhotoPixels>) => {
  const piece = packshotPixels(event.data)
  self.postMessage(piece, { transfer: piece ? [piece.data.buffer] : [] })
}
