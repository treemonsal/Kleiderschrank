import { accessoryKind } from './accessories'
import { colorHarmony, styleCoherence } from './color-harmony'
import { topLayer } from './layers'
import { createLookScorer, pickVaried } from './look-score'
import { SEASONS, type Category, type Garment } from './model'
import {
  DEFAULT_OUTFIT_OPTIONS,
  type OutfitFeedback,
  type Preferences,
} from './outfit-model'
import { feedbackForOccasion } from './personalization'
import { formality, outfitTone, patternHarmony } from './styling-rules'
import {
  dayNeeds,
  isBoots,
  isShort,
  knownWarmth,
  unsuitable,
} from './weather-fit'

/**
 * „Im Laden prüfen“: is a piece worth buying for this wardrobe? Yes takes
 * three outfits out of real pieces that do not clash; everything else is a
 * no with its reason. A wardrobe too small for three outfits gets no verdict
 * instead of a wrong one. Laundry does not matter, sorted-out pieces are gone.
 */
export interface Verdict {
  answer: 'yes' | 'no' | 'open'
  reason: string
  /** At most three outfits with the piece, visibly different ones. */
  looks: Garment[][]
  /** Pieces in the wardrobe that already do the same job. */
  similar: Garment[]
}
export const OUTFITS_NEEDED = 3

const RECIPES: Category[][] = [
  ['Oberteile', 'Hosen', 'Schuhe'],
  ['Kleider', 'Schuhe'],
]
/** What a piece is counted against: „Passt zu 4 von 5 Hosen“. */
const PARTNERS: Record<Category, Category[]> = {
  Oberteile: ['Hosen'],
  Hosen: ['Oberteile'],
  Kleider: ['Schuhe'],
  Jacken: ['Oberteile', 'Kleider'],
  Schuhe: ['Hosen', 'Kleider'],
  Accessoires: ['Oberteile', 'Kleider'],
}
const WITH: Record<Category, string> = {
  Oberteile: 'Oberteilen',
  Hosen: 'Hosen',
  Kleider: 'Kleidern',
  Jacken: 'Jacken',
  Schuhe: 'Paar Schuhen',
  Accessoires: 'Accessoires',
}
/**
 * That many alike are enough: basics may repeat, a coat rather not. While
 * only kind and colour are known, it takes one more to say no.
 */
function enoughOf(piece: Garment): number {
  const known =
    formality(piece) !== undefined || knownWarmth(piece) !== undefined
  const limit =
    topLayer(piece) === 'base'
      ? 3
      : topLayer(piece) || piece.category === 'Hosen'
        ? 2
        : 1
  return limit + (known ? 0 : 1)
}

/** Same job, same colour: with one of them the other stays in the drawer. */
export function isSimilar(a: Garment, b: Garment): boolean {
  const near = (x: number | undefined, y: number | undefined, gap: number) =>
    x === undefined || y === undefined || Math.abs(x - y) <= gap
  return (
    a.category === b.category &&
    !!a.color &&
    a.color === b.color &&
    !!a.secondaryColors?.length === !!b.secondaryColors?.length &&
    topLayer(a) === topLayer(b) &&
    isShort(a) === isShort(b) &&
    isBoots(a) === isBoots(b) &&
    (a.category !== 'Accessoires' || accessoryKind(a) === accessoryKind(b)) &&
    near(formality(a), formality(b), 1) &&
    near(knownWarmth(a), knownWarmth(b), 1)
  )
}

const SEASON_DAYS = SEASONS.map((season) => dayNeeds(undefined, season))
/** Why these pieces do not go together; nothing when they do. */
function clashOf(items: Garment[]): string | undefined {
  const tone = outfitTone(items, 'Alltag')
  const pattern = patternHarmony(items)
  return (
    colorHarmony(items).clash ??
    styleCoherence(items).note ??
    (tone.score <= -1 ? tone.note : undefined) ??
    (pattern.score < 0 ? pattern.note : undefined) ??
    (SEASON_DAYS.every((day) => items.some((item) => unsuitable(item, day)))
      ? 'Das passt zu keiner gemeinsamen Jahreszeit.'
      : undefined)
  )
}

const mostFrequent = (words: string[]) => {
  const counts = new Map<string, number>()
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
}

export function judge(
  piece: Garment,
  wardrobe: Garment[],
  preferences: Preferences,
  feedback: OutfitFeedback[],
  /** Pieces nobody wore for months although worn days are recorded. */
  idle: ReadonlySet<string> = new Set(),
): Verdict {
  const owned = wardrobe
    .filter((item) => !item.archivedAt && item.id !== piece.id)
    .map((item) => (item.inLaundry ? { ...item, inLaundry: false } : item))
  const similar = owned.filter((item) => isSimilar(piece, item))
  const answer = (
    answer: Verdict['answer'],
    reason: string,
    looks: Garment[][] = [],
  ): Verdict => ({ answer, reason, looks, similar })

  if (similar.length >= enoughOf(piece))
    return answer(
      'no',
      similar.length > 1
        ? `Du hast schon ${similar.length} ähnliche Stücke.`
        : 'Du hast schon ein ähnliches Stück.',
    )
  if (similar.some((item) => idle.has(item.id)))
    return answer(
      'no',
      'Du hast ein ähnliches Stück und trägst es seit zwei Monaten nicht.',
    )
  if (preferences.styleProfile?.avoidColors.includes(piece.color))
    return answer(
      'no',
      `${piece.color} willst du laut Stilprofil seltener tragen.`,
    )

  // Without a colour nobody can say whether a piece clashes.
  const pool = owned.filter((item) => item.color)
  const recipes = RECIPES.some((recipe) => recipe.includes(piece.category))
    ? RECIPES.filter((recipe) => recipe.includes(piece.category))
    : RECIPES
  const slots = recipes.map((recipe) =>
    recipe.filter((category) => category !== piece.category),
  )
  // Every outfit of the wardrobe that works on its own, before the new piece.
  const bases = slots.flatMap((categories) =>
    categories.reduce<Garment[][]>(
      (looks, category) =>
        looks.flatMap((look) =>
          pool
            .filter((item) => item.category === category)
            .map((item) => [...look, item])
            .filter((next) => !clashOf(next)),
        ),
      [[]],
    ),
  )
  const clashes: string[] = []
  const outfits = bases.flatMap((base) => {
    const selected = [...base, piece]
    const clash = clashOf(selected)
    if (clash) clashes.push(clash)
    return clash ? [] : [selected]
  })
  if (bases.length >= OUTFITS_NEEDED && outfits.length < OUTFITS_NEEDED)
    return answer(
      'no',
      [
        outfits.length
          ? `Ergibt nur ${outfits.length} Outfit${outfits.length > 1 ? 's' : ''} aus deinem Kleiderschrank.`
          : 'Passt zu nichts in deinem Kleiderschrank.',
        mostFrequent(clashes),
      ].join(' '),
    )

  const scorer = createLookScorer({
    items: [...pool, piece],
    eligible: [...pool, piece],
    options: DEFAULT_OUTFIT_OPTIONS,
    preferences,
    feedback: feedbackForOccasion(feedback, DEFAULT_OUTFIT_OPTIONS.occasion),
  })
  const looks = pickVaried(
    outfits.map((selected) => ({ selected, score: scorer.rate(selected) })),
    5,
    OUTFITS_NEEDED,
  ).map((look) => look.selected)
  if (bases.length < OUTFITS_NEEDED) {
    const needed = [...new Set(slots.flat())]
    const missing = needed.filter(
      (category) => !pool.some((item) => item.category === category),
    )
    const colorless = owned.length - pool.length
    return answer(
      'open',
      `Für drei Outfits fehlen noch ${(missing.length ? missing : needed).join(' oder ')} im Kleiderschrank.` +
        (colorless
          ? ` Bei ${colorless} ${colorless > 1 ? 'Stücken' : 'Stück'} fehlt die Farbe.`
          : ''),
      looks,
    )
  }
  const partner =
    PARTNERS[piece.category].find((category) =>
      pool.some((item) => item.category === category),
    ) ?? PARTNERS[piece.category][0]
  const all = pool.filter((item) => item.category === partner)
  const fitting = all.filter((item) =>
    outfits.some((selected) => selected.includes(item)),
  )
  return answer(
    'yes',
    all.length > 1
      ? `Passt zu ${fitting.length} von ${all.length} ${WITH[partner]}.`
      : `Ergibt ${outfits.length} Outfits aus deinem Kleiderschrank.`,
    looks,
  )
}
