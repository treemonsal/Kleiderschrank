/*
 * Since 0.51.0 a shop photo is cut out as soon as its piece is added. Pieces
 * from before still show the white box, so each of them gets one quiet try
 * after the start. Only one: whoever goes back to the original photo in the
 * editor keeps it. The original always stays stored beside the cut-out.
 */
import { attachCutout, db } from './db'
import { packshotCutout } from './packshot-cutout'
import { whenClosed } from './photo-queue'

const HANDLED_KEY = 'mystyle-old-photos-v1'
/** When 0.51.0 went live. */
const CUT_ON_ADDING_SINCE = '2026-12-23T18:15:00.000Z'

function readHandled(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(HANDLED_KEY) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

/** Returns whether the piece is settled, or has to wait for the next start. */
async function handle(id: string): Promise<boolean> {
  await whenClosed(id)
  const item = await db.garments.get(id)
  if (!item?.photo || item.cutout) return true
  const cutout = await packshotCutout(item.photo)
  if (!cutout) return true
  await whenClosed(id)
  // Refuses when the piece has been changed in the meantime.
  return attachCutout(id, item.updatedAt, cutout)
}

export async function cutOutOldPhotos(): Promise<void> {
  const handled = new Set(readHandled())
  const waiting = await db.garments
    .filter(
      (item) =>
        !!item.photo &&
        item.createdAt < CUT_ON_ADDING_SINCE &&
        !handled.has(item.id),
    )
    .primaryKeys()
  for (const id of waiting) {
    // A full storage or an unreadable photo must not hold up the others.
    if (!(await handle(id).catch(() => false))) continue
    handled.add(id)
    try {
      localStorage.setItem(HANDLED_KEY, JSON.stringify([...handled]))
    } catch {
      // Without the note the piece simply gets another try.
    }
  }
}
