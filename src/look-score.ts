import { localDay } from './calendar'
import { comfortOffset, eligibleGarments } from './eligible'
import { topLayer } from './layers'
import type { Garment } from './model'
import { createCompatibilityScorer } from './outfit-compatibility'
import type { OutfitFeedback, OutfitOptions, Preferences } from './outfit-model'
import { createPersonalizationScorer, ratingWeight } from './personalization'
import type { OutfitRefinement } from './refinement-model'
import { rotation, type Turn } from './rotation'
import {
  occasionItemScore,
  occasionLookScore,
  outfitTone,
  patternHarmony,
  seasonFor,
  seasonScore,
  tooCasualFor,
  wornTogetherScore,
} from './styling-rules'
import { swapScores } from './swap-history'
import type { RecentWear } from './wear-history'
import type { WeatherDay } from './weather'
import {
  dayNeeds,
  jacketNeed,
  layerScore,
  unsuitable,
  weatherScore,
} from './weather-fit'

/** Penalty by days since a piece was really worn (yesterday: 1). */
const WORN = [4.5, 4.5, 2.2, 1.1, 0.6, 0.35, 0.2]
/** The same without a journal, by the turns of rotation.ts. */
const PAUSE = [0, 3.4, 1.4, 0.5]
/** Shoes and jackets may be worn again; tops, trousers and dresses pause. */
const PAUSE_WEIGHT: Record<Garment['category'], number> = {
  Oberteile: 1,
  Hosen: 1,
  Kleider: 1,
  Schuhe: 0.15,
  Jacken: 0.05,
  Accessoires: 0.08,
}

export const isBase = (item: Garment) => topLayer(item) === 'base'
export const isPullover = (item: Garment) => topLayer(item) === 'mid'

/**
 * The best looks, but visibly different ones: a shared piece costs up to
 * `weight` points, so three looks never only swap a shoe.
 */
export function pickVaried<T extends { selected: Garment[]; score: number }>(
  ranked: T[],
  weight: number,
  limit = 3,
): T[] {
  const open = [...ranked]
  const picked: T[] = []
  while (open.length && picked.length < limit) {
    const scores = open.map(({ selected, score }) => {
      const shared = picked.map(
        (look) =>
          selected.filter((item) => look.selected.includes(item)).length,
      )
      return score - (Math.max(0, ...shared) / selected.length) * weight
    })
    const best = scores.indexOf(Math.max(...scores))
    picked.push(...open.splice(best, 1))
  }
  return picked
}

/**
 * How well pieces and whole looks suit this person and this day. The
 * suggestions (generator.ts) and the swap of a single piece
 * (outfit-customization.ts) both ask here, so they never disagree.
 */
export function createLookScorer({
  items,
  eligible,
  options,
  preferences,
  feedback,
  weather,
  history,
  wearCounts = new Map(),
  refining,
}: {
  items: Garment[]
  eligible: Garment[]
  options: OutfitOptions
  preferences: Preferences
  /** Only ratings that count for this occasion (feedbackForOccasion). */
  feedback: OutfitFeedback[]
  weather?: WeatherDay
  history?: RecentWear
  wearCounts?: Map<string, number>
  /** A change of a given look was asked for, not a new suggestion. */
  refining?: OutfitRefinement['intent']
}) {
  const offset = comfortOffset(preferences.comfort)
  const personal = createPersonalizationScorer(items, preferences, feedback)
  const profile =
    preferences.styleProfile?.status === 'completed'
      ? preferences.styleProfile
      : undefined
  const variety = profile?.variety ?? 'balanced'
  const change = variety === 'familiar' ? 0.35 : variety === 'explore' ? 1.5 : 1
  const compatibility = createCompatibilityScorer(feedback)
  // Pieces that keep turning up in liked or turned down looks. One rejection
  // says nothing about a single piece, „Zu auffällig“ never does.
  const pieceVotes = new Map<string, number>()
  const turnedDown = new Map<string, number>()
  for (const entry of feedback) {
    const weight = ratingWeight(entry.updatedAt)
    if (entry.verdict === 'liked')
      for (const id of entry.garmentIds)
        pieceVotes.set(
          id,
          Math.min(1.5, (pieceVotes.get(id) ?? 0) + 0.3 * weight),
        )
    else if (entry.reason !== 'bold' && entry.reason !== 'colors')
      for (const id of entry.garmentIds)
        turnedDown.set(id, (turnedDown.get(id) ?? 0) + weight)
  }
  const day = history?.day ?? weather?.day ?? localDay()
  const season = seasonFor(day, weather)
  const swaps = swapScores(preferences.swaps, day)
  // „Wärmer“ asks for more than the day itself.
  const needs = dayNeeds(
    weather,
    options.season !== 'Alle'
      ? options.season
      : history?.day
        ? season
        : undefined,
    offset - (refining === 'warmer' ? 8 : 0),
  )
  // The date alone rules out sandals in winter, but does not ask for a jacket:
  // with the weather switched off, that takes a chosen season.
  const jacket =
    needs && (weather || refining || options.season !== 'Alle')
      ? jacketNeed(needs)
      : { must: false, wanted: false, benefit: 0 }

  const strict = options.occasion === 'Büro' || options.occasion === 'Abend'
  // Office and evening are strict, but a hoodie that is the only warm layer
  // still beats freezing.
  const smartPullover = eligible.some(
    (item) => isPullover(item) && !occasionItemScore(item, options.occasion),
  )
  const occasionScore = (item: Garment) => {
    const value = occasionItemScore(item, options.occasion)
    // A plain T-shirt or jeans may take its turn, a hoodie rather not.
    const clear = strict && value < -1.3
    return value * (clear && (smartPullover || !isPullover(item)) ? 1.4 : 0.8)
  }
  /** On mild days a single pullover may pause, in the cold it may not. */
  const pulloverOptional = !needs || needs.mean >= 10
  const turns = new Map<string, Turn>()
  if (history?.turn !== undefined && !refining) {
    // Laundry stays in the order, so a wash day does not shuffle the turns.
    const wearable = eligibleGarments(
      items.map((item) =>
        item.inLaundry ? { ...item, inLaundry: false } : item,
      ),
      options,
      weather,
      preferences.comfort,
    ).filter(
      (item) =>
        !unsuitable(item, needs) && !tooCasualFor(item, options.occasion),
    )
    const ids = (test: (item: Garment) => boolean) =>
      wearable.filter(test).map((item) => item.id)
    const separates =
      wearable.some((item) => item.category === 'Oberteile') &&
      wearable.some((item) => item.category === 'Hosen')
    for (const order of [
      rotation(ids(isBase), history.turn),
      rotation(ids(isPullover), history.turn, {
        minGroups: pulloverOptional ? 2 : 1,
      }),
      rotation(
        ids((item) => item.category === 'Hosen'),
        history.turn,
        { shift: true },
      ),
      rotation(
        ids((item) => item.category === 'Kleider'),
        history.turn,
        { minGroups: separates ? 3 : 1 },
      ),
      rotation(
        ids((item) => item.category === 'Schuhe'),
        history.turn,
        { shift: true },
      ),
    ])
      for (const [id, turn] of order) turns.set(id, turn)
  }

  // What a person likes about a piece; averaged over the look.
  const tasteCache = new Map<string, number>()
  function taste(item: Garment): number {
    const cached = tasteCache.get(item.id)
    if (cached !== undefined) return cached
    const value =
      (item.favorite ? 1.5 : 0) +
      (preferences.colors.includes(item.color) ? 2 : 0) +
      (item.styles.some((style) => preferences.styles.includes(style))
        ? 2
        : 0) +
      (options.style !== 'Alle' && item.styles.includes(options.style)
        ? 3
        : 0) +
      seasonScore(item, season) +
      (pieceVotes.get(item.id) ?? 0) +
      personal.itemScore(item) +
      (variety === 'familiar'
        ? Math.min(1, (wearCounts.get(item.id) ?? 0) * 0.2)
        : 0)
    tasteCache.set(item.id, value)
    return value
  }
  // What the day says about a piece: weather, its turn, what was swapped or
  // turned down again and again. Counts in full, never averaged away.
  const journal = !!history?.last?.size
  const dayCache = new Map<string, number>()
  function dayScore(item: Garment): number {
    const cached = dayCache.get(item.id)
    if (cached !== undefined) return cached
    // Dry feet matter more than a change of shoes.
    const weight =
      needs?.wet && item.category === 'Schuhe' ? 0 : PAUSE_WEIGHT[item.category]
    const turn = turns.get(item.id)
    const age = history?.pieces.get(item.id)
    const pause = Math.max(
      age === undefined ? 0 : (WORN[age] ?? 0),
      turn ? (PAUSE[turn.rest] ?? 0) : 0,
    )
    const last = history?.last?.get(item.id)
    const forgotten = !journal
      ? 0
      : last === undefined || last >= 21
        ? 0.9
        : last >= 14
          ? 0.6
          : last >= 8
            ? 0.3
            : 0
    const value =
      weatherScore(item, needs) +
      occasionScore(item) -
      (hasAlternative(item) ? pause * weight * change : 0) +
      Math.max(turn?.due ?? 0, forgotten) * (weight === 1 ? 1 : 0.3) * change +
      (item.favorite && weight === 1 ? 0.8 : 0) +
      (swaps.get(item.id) ?? 0) -
      Math.min(1.5, Math.max(0, (turnedDown.get(item.id) ?? 0) - 1) * 0.6)
    dayCache.set(item.id, value)
    return value
  }
  const slot = (item: Garment) => topLayer(item) ?? item.category
  const slots = new Map<string, number>()
  for (const item of eligible)
    slots.set(slot(item), (slots.get(slot(item)) ?? 0) + 1)
  /** The only pullover may be worn again; two of a kind take turns. */
  const hasAlternative = (item: Garment) =>
    item.category === 'Kleider' ||
    (pulloverOptional && isPullover(item)) ||
    (slots.get(slot(item)) ?? 0) > 1

  /** Everything that depends on the pieces, not on the exact combination. */
  function rate(selected: Garment[]): number {
    let score = 0,
      liking = 0,
      count = 0
    for (const item of selected) {
      if (item.category === 'Accessoires') score += taste(item) * 0.25
      else {
        liking += taste(item)
        count++
      }
      score += dayScore(item)
      if (item.category === 'Jacken') score += jacket.benefit
    }
    score += liking / Math.max(1, count)
    score += compatibility(selected).score
    score += personal.lookScore(selected)
    score += occasionLookScore(selected, options.occasion).score
    score += patternHarmony(selected).score
    score += outfitTone(selected, options.occasion).score
    score += layerScore(selected, needs)
    if (history?.together)
      score += wornTogetherScore(selected, history.together)
    return score
  }
  return {
    rate,
    taste,
    dayScore,
    compatibility,
    personal,
    variety,
    change,
    season,
    offset,
    needs,
    jacket,
    turns,
  }
}
