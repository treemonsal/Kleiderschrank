import { localDay, type CalendarEntry } from './calendar'
import { outfitKey, type SavedOutfit } from './outfit-model'
import { wornTogether } from './styling-rules'
export interface RecentWear {
  pieces: Map<string, number>
  combinations: Map<string, number>
  /** The day the suggestion is for. */
  day?: string
  /** Pairs confirmed worn together in the last 180 days. */
  together?: Map<string, number>
  /** Days since a piece was last worn, up to 180 days back. */
  last?: Map<string, number>
  /** Step of the rotation (rotation.ts): the day, or each new suggestion. */
  turn?: number
}
export function recentWear(
  entries: CalendarEntry[],
  outfits: SavedOutfit[],
  day: string,
  today = localDay(),
): RecentWear {
  const result: RecentWear = { pieces: new Map(), combinations: new Map(), day }
  const cutoff = day < today ? day : today
  const looks: string[][] = []
  const last = new Map<string, number>()
  for (const entry of entries) {
    if (entry.status !== 'worn' || entry.day > cutoff) continue
    const outfit = outfits.find((item) => item.id === entry.outfitId)
    if (!outfit) continue
    const age = Math.round(
      (Date.parse(`${day}T12:00:00Z`) - Date.parse(`${entry.day}T12:00:00Z`)) /
        86400000,
    )
    if (age >= 0 && age <= 180) {
      looks.push(outfit.garmentIds)
      for (const id of outfit.garmentIds)
        last.set(id, Math.min(last.get(id) ?? Infinity, age))
    }
    if (age < 0 || age > 7) continue
    const key = outfitKey(outfit.garmentIds)
    result.combinations.set(
      key,
      Math.min(result.combinations.get(key) ?? Infinity, age),
    )
    for (const id of outfit.garmentIds)
      result.pieces.set(id, Math.min(result.pieces.get(id) ?? Infinity, age))
  }
  result.together = wornTogether(looks)
  result.last = last
  return result
}
export function recentPiecePenalty(id: string, history?: RecentWear) {
  const age = history?.pieces.get(id)
  return age === undefined ? 0 : (Math.max(0, 7 - age) / 7) * 3
}
export function recentCombinationPenalty(key: string, history?: RecentWear) {
  const age = history?.combinations.get(key)
  return age === undefined ? 0 : (Math.max(0, 8 - age) / 8) * 12
}
