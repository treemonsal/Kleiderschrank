import { isDay } from './calendar'

/** One piece exchanged in a daily outfit: `out` left, `in` took its place. */
export interface SwapNote {
  day: string
  out: string
  in: string
}
export const MAX_SWAPS = 60
const WINDOW = 120

/** Adds a swap; swapping straight back on the same day takes it off again. */
export function recordSwap(
  notes: SwapNote[] | undefined,
  note: SwapNote,
): SwapNote[] {
  const list = notes ?? []
  const undone = list.findIndex(
    (item) =>
      item.day === note.day && item.out === note.in && item.in === note.out,
  )
  return (
    undone >= 0 ? list.filter((_, index) => index !== undone) : [...list, note]
  ).slice(-MAX_SWAPS)
}

/**
 * What repeated swaps say about a piece. A single swap may just be a mood and
 * hardly counts; a piece exchanged on several days comes up less often, one
 * that was picked instead a little more often.
 */
export function swapScores(
  notes: SwapNote[] | undefined,
  day: string,
): Map<string, number> {
  const out = new Map<string, Set<string>>(),
    into = new Map<string, Set<string>>()
  const now = Date.parse(`${day}T12:00:00Z`)
  for (const note of notes ?? []) {
    const age = (now - Date.parse(`${note.day}T12:00:00Z`)) / 86400000
    if (!(age >= 0 && age <= WINDOW)) continue
    for (const [map, id] of [
      [out, note.out],
      [into, note.in],
    ] as const)
      map.set(id, (map.get(id) ?? new Set()).add(note.day))
  }
  const scores = new Map<string, number>()
  for (const [id, days] of out)
    scores.set(id, days.size >= 3 ? -1.8 : days.size === 2 ? -1 : -0.3)
  for (const [id, days] of into)
    scores.set(id, (scores.get(id) ?? 0) + Math.min(0.9, days.size * 0.3))
  return scores
}

/** Both devices keep their swaps: the union; `a` itself if `b` adds nothing. */
export function mergeSwaps(
  a: SwapNote[] | undefined,
  b: SwapNote[] | undefined,
): SwapNote[] | undefined {
  if (!b?.length) return a
  const key = (note: SwapNote) => `${note.day}|${note.out}|${note.in}`
  const known = new Set(a?.map(key))
  const merged = [
    ...new Map([...(a ?? []), ...b].map((note) => [key(note), note])).entries(),
  ]
    // The same order on every device, so that repeated syncing settles.
    .sort(([x], [y]) => (x < y ? -1 : 1))
    .slice(-MAX_SWAPS)
  // Nothing new: the same list, so nobody has to save or upload.
  return merged.every(([id]) => known.has(id))
    ? a
    : merged.map(([, note]) => note)
}

/** Reads swaps from a backup; undefined when the value is malformed. */
export function parseSwaps(value: unknown): SwapNote[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_SWAPS) return undefined
  const id = (text: unknown): text is string =>
    typeof text === 'string' &&
    text.length <= 100 &&
    /^[A-Za-z0-9_.:-]+$/.test(text)
  const notes = value as SwapNote[]
  return notes.every(
    (note) =>
      !!note &&
      isDay(note.day) &&
      id(note.out) &&
      id(note.in) &&
      note.out !== note.in,
  )
    ? notes.map((note) => ({ day: note.day, out: note.out, in: note.in }))
    : undefined
}
