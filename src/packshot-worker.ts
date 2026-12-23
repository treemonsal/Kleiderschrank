/* Cuts a shop photo out beside the page, which stays smooth meanwhile. */
import type { PhotoPixels } from './photo-color'
import { packshotPixels } from './packshot'

self.onmessage = (event: MessageEvent<PhotoPixels>) => {
  const piece = packshotPixels(event.data)
  self.postMessage(piece, { transfer: piece ? [piece.data.buffer] : [] })
}
