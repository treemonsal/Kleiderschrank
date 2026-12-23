/**
 * Variety without a journal. Most days nobody confirms what was worn, so the
 * app cannot know what it suggested yesterday. Each category is therefore
 * split into fixed groups that take turns by day: a piece that could be
 * suggested today rests tomorrow, and inside its group the one that waited
 * longest comes first. Same day and same wardrobe give the same turns.
 */
function hash(id: string): number {
  let value = 2166136261
  for (let i = 0; i < id.length; i++)
    value = Math.imul(value ^ id.charCodeAt(i), 16777619)
  return value >>> 0
}

export interface Turn {
  /** 0: may come today; 1: had its turn yesterday; 2: the day before … */
  rest: number
  /** 0 … 1, highest for the piece of today's group that waited longest. */
  due: number
}

export function dayIndex(day: string): number {
  return Math.round(Date.parse(`${day}T12:00:00Z`) / 86400000)
}

/**
 * `shift` moves the order on after each round, so that tops and trousers do
 * not always meet in the same pairs. `minGroups` lets a single dress pause
 * although there is no second one.
 */
export function rotation(
  ids: string[],
  step: number,
  { shift = false, minGroups = 1 } = {},
): Map<string, Turn> {
  const sorted = [...ids].sort((a, b) => hash(a) - hash(b) || (a < b ? -1 : 1))
  const groups = Math.max(
    minGroups,
    sorted.length < 3 ? sorted.length : sorted.length < 8 ? 3 : 4,
  )
  const turns = new Map<string, Turn>()
  if (groups < 2) {
    for (const id of sorted) turns.set(id, { rest: 0, due: 0 })
    return turns
  }
  const mod = (value: number, by: number) => ((value % by) + by) % by
  const groupOf = (day: number) =>
    mod(day + (shift && groups > 2 ? Math.floor(day / groups) : 0), groups)
  const today = groupOf(step)
  const round = Math.floor(step / groups)
  sorted.forEach((id, index) => {
    const group = index % groups
    if (group === today) {
      const members = Math.ceil((sorted.length - group) / groups)
      const waiting = mod(Math.floor(index / groups) - round, members)
      turns.set(id, { rest: 0, due: 1 - waiting / members })
      return
    }
    let rest = 1
    while (rest < 2 * groups && groupOf(step - rest) !== group) rest++
    turns.set(id, { rest, due: 0 })
  })
  return turns
}
