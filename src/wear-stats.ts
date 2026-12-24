import { localDay, shiftDay, type CalendarEntry } from './calendar'
import type { Garment } from './model'
import type { SavedOutfit } from './outfit-model'
import { seasonFor } from './styling-rules'
import { dayNeeds, unsuitable } from './weather-fit'

export interface WearStats {
  count: number
  lastWorn?: string
}

/** Confirmed wear days per piece; planned and future days never count. */
export function wearStats(
  entries: CalendarEntry[],
  outfits: SavedOutfit[],
  today = localDay(),
): Map<string, WearStats> {
  const stats = new Map<string, WearStats>()
  const byId = new Map(outfits.map((outfit) => [outfit.id, outfit]))
  for (const entry of entries) {
    if (entry.status !== 'worn' || entry.day > today) continue
    for (const id of new Set(byId.get(entry.outfitId)?.garmentIds ?? [])) {
      const current = stats.get(id) ?? { count: 0 }
      stats.set(id, {
        count: current.count + 1,
        lastWorn:
          !current.lastWorn || entry.day > current.lastWorn
            ? entry.day
            : current.lastWorn,
      })
    }
  }
  return stats
}

/** „heute“, „gestern“ or „vor N Tagen“ for a worn day. */
export function lastWorn(day: string, today = localDay()) {
  const days = Math.round(
    (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) /
      86400000,
  )
  return days <= 0 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`
}

export function describeWear(stats: WearStats | undefined, today = localDay()) {
  if (!stats?.count || !stats.lastWorn) return 'Noch nie getragen'
  return `${stats.count}× getragen · zuletzt ${lastWorn(stats.lastWorn, today)}`
}

export const formatChf = (value: number) =>
  new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: value % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(value)

/** Two months without being worn, while enough other days are recorded. */
const IDLE_DAYS = 60
const RECORDED_DAYS = 20

/**
 * Pieces that hang around: there for two months, right for the season and
 * still in none of the recorded outfits. Without a kept journal nobody can
 * tell, so then there are none.
 */
export function idlePieces(
  items: Garment[],
  entries: CalendarEntry[],
  outfits: SavedOutfit[],
  today = localDay(),
): Set<string> {
  const since = shiftDay(today, -IDLE_DAYS)!
  const recorded = entries.filter(
    (entry) =>
      entry.status === 'worn' && entry.day > since && entry.day <= today,
  )
  if (recorded.length < RECORDED_DAYS) return new Set()
  const worn = wearStats(recorded, outfits, today)
  // A coat in October: too warm for it most of the time, so not idle yet.
  const seasons = [seasonFor(since), seasonFor(today)]
  return new Set(
    items
      .filter(
        (item) =>
          !worn.has(item.id) &&
          localDay(new Date(item.createdAt)) <= since &&
          seasons.every(
            (season) =>
              (!item.seasons.length || item.seasons.includes(season)) &&
              !unsuitable(item, dayNeeds(undefined, season)),
          ),
      )
      .map((item) => item.id),
  )
}
