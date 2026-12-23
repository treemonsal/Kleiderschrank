import type { Garment } from './model'
import type { OutfitFeedback } from './outfit-model'
import {
  colorBalance,
  colorHarmony,
  styleCoherence,
  type Harmony,
} from './color-harmony'
import { ratingWeight } from './personalization'

type Pairs = Map<string, Map<string, number>>
function read(pairs: Pairs, a: string, b: string): number {
  return (a < b ? pairs.get(a)?.get(b) : pairs.get(b)?.get(a)) ?? 0
}
function write(pairs: Pairs, a: string, b: string, value: number) {
  const [first, second] = a < b ? [a, b] : [b, a]
  const inner = pairs.get(first) ?? new Map<string, number>()
  inner.set(second, value)
  pairs.set(first, inner)
}
const CORE = ['Oberteile', 'Hosen', 'Kleider', 'Schuhe']

// Bounded, explicit signals from rated combinations, never inferred from a skipped look.
export function createCompatibilityScorer(
  feedback: OutfitFeedback[],
  now = Date.now(),
) {
  // Each liked pair keeps the weight of its newest rating.
  const likedPairs: Pairs = new Map()
  const rejectedPairs: Pairs = new Map()
  for (const entry of feedback) {
    const weight = ratingWeight(entry.updatedAt, now)
    const liked = entry.verdict === 'liked'
    const pairs = liked ? likedPairs : rejectedPairs
    for (let i = 0; i < entry.garmentIds.length; i++)
      for (let j = i + 1; j < entry.garmentIds.length; j++) {
        const a = entry.garmentIds[i],
          b = entry.garmentIds[j],
          before = read(pairs, a, b)
        // Two dislikes of the same pair count more than one, up to a limit.
        write(
          pairs,
          a,
          b,
          liked ? Math.max(before, weight) : Math.min(2, before + weight),
        )
      }
  }
  const harmonies = new Map<string, { balance: number; harmony: Harmony }>()
  function colors(items: Garment[]) {
    const key = items.map((item) => `${item.category}:${item.color}`).join('|')
    let result = harmonies.get(key)
    if (!result) {
      const known = items.filter((item) => item.color)
      result = {
        balance: colorBalance(items).score,
        harmony: colorHarmony(known),
      }
      harmonies.set(key, result)
    }
    return result
  }
  return (items: Garment[]) => {
    let stylePairs = 0,
      sharedStyles = 0,
      liked = 0,
      disliked = 0,
      pairs = 0
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i],
          b = items[j]
        pairs++
        if (likedPairs.size) liked += read(likedPairs, a.id, b.id)
        if (
          rejectedPairs.size &&
          CORE.includes(a.category) &&
          CORE.includes(b.category)
        )
          // The top with these trousers is what was turned down; the shoes
          // were only part of it.
          disliked +=
            read(rejectedPairs, a.id, b.id) *
            (a.category === 'Schuhe' || b.category === 'Schuhe' ? 0.4 : 1.4)
        if (a.styles.length && b.styles.length) {
          stylePairs++
          if (a.styles.some((style) => b.styles.includes(style))) sharedStyles++
        }
      }
    const style = stylePairs ? (sharedStyles / stylePairs) * 1.5 : 0
    const familiarity = pairs ? (liked / pairs) * 2 : 0
    const { balance, harmony } = colors(items)
    const coherence = styleCoherence(items)
    return {
      score:
        balance +
        style +
        familiarity -
        Math.min(4, disliked) +
        harmony.score +
        coherence.score,
      familiar: liked > 0,
      sharedStyle: sharedStyles > 0,
      colorNote: harmony.note,
      colorScore: harmony.score,
      styleNote: coherence.note,
    }
  }
}
