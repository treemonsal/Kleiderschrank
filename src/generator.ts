import { topLayer } from './layers'
import { accessorySets } from './accessories'
import { localDay } from './calendar'
import {
  occasionItemScore,
  occasionLookScore,
  patternHarmony,
  seasonFor,
  seasonScore,
  outfitTone,
  tooCasualFor,
  wornTogetherScore,
} from './styling-rules'
import {
  dayNeeds,
  jacketNeed,
  layerScore,
  pulloverDay,
  unsuitable,
  weatherScore,
} from './weather-fit'
import { rotation, type Turn } from './rotation'
import { swapScores } from './swap-history'
import { explainLook } from './look-reasons'
import {
  acceptsRefinement,
  refinementChanges,
  validRefinement,
  type OutfitRefinement,
} from './refinement-model'
import type { Garment } from './model'
import {
  createPersonalizationScorer,
  feedbackForOccasion,
  ratingWeight,
} from './personalization'
import { createCompatibilityScorer } from './outfit-compatibility'
import { recentCombinationPenalty, type RecentWear } from './wear-history'
import type { WeatherDay } from './weather'
import {
  outfitKey,
  isCompleteOutfit,
  type OutfitCandidate,
  type OutfitFeedback,
  type OutfitOptions,
  type Preferences,
} from './outfit-model'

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
/** How many pairs and bases are worked out in full. */
const BEST_PAIRS = 40
const BEST_BASES = 32
function noise(key: string, seed: number): number {
  let value = seed | 0
  for (let i = 0; i < key.length; i++)
    value = Math.imul(value ^ key.charCodeAt(i), 16777619)
  return (value >>> 0) / 4294967296
}
/** Perceived temperature shift: people who feel cold need layers earlier. */
export function comfortOffset(comfort: Preferences['comfort']): number {
  return comfort === 'cold' ? -4 : comfort === 'warm' ? 3 : 0
}
export function eligibleGarments(
  items: Garment[],
  options: OutfitOptions,
  weather?: WeatherDay,
  offset = 0,
): Garment[] {
  // Unknown seasons stay eligible; conflicting explicitly entered seasons do not.
  return items.filter(
    (item) =>
      !item.inLaundry &&
      !item.archivedAt &&
      (options.season === 'Alle' ||
        !item.seasons.length ||
        item.seasons.includes(options.season)) &&
      !(
        (options.occasion === 'Büro' || options.occasion === 'Abend') &&
        item.styles.length > 0 &&
        item.styles.every(
          (style) => style === 'Sportlich' || style === 'Streetwear',
        )
      ) &&
      !(
        weather &&
        item.seasons.length > 0 &&
        ((weather.max + offset <= 10 &&
          item.seasons.every((season) => season === 'Sommer')) ||
          (weather.min + offset >= 18 &&
            weather.max + offset >= 25 &&
            item.seasons.every((season) => season === 'Winter')))
      ),
  )
}
export function missingOutfitMessage(
  items: Garment[],
  options: OutfitOptions,
  weather?: WeatherDay,
  offset = 0,
): string {
  const eligible = eligibleGarments(items, options, weather, offset)
  const has = (category: string) =>
    eligible.some((item) => item.category === category)
  if (!has('Schuhe'))
    return items.some((item) => item.category === 'Schuhe' && item.inLaundry)
      ? 'Passende Schuhe liegen in der Wäsche. Nimm ein sauberes Paar aus der Wäsche oder ergänze eines.'
      : 'Für diese Auswahl fehlen passende Schuhe. Ergänze ein Paar im Kleiderschrank.'
  if (!has('Kleider') && !(has('Oberteile') && has('Hosen')))
    return 'Für diese Auswahl brauchst du ein Kleid oder ein Oberteil mit Hose. Ergänze Stücke im Kleiderschrank.'
  return 'Gerade gibt es keinen neuen Vorschlag. Versuche einen anderen Anlass oder nimm Ablehnungen im Stilprofil zurück.'
}

export function generateOutfits(
  items: Garment[],
  options: OutfitOptions,
  preferences: Preferences,
  feedback: OutfitFeedback[],
  seed = 0,
  weather?: WeatherDay,
  wearCounts: Map<string, number> = new Map(),
  history?: RecentWear,
  excluded: ReadonlySet<string> = new Set(),
  refinement?: OutfitRefinement,
): OutfitCandidate[] {
  if (refinement && !validRefinement(items, refinement)) return []
  const offset = comfortOffset(preferences.comfort)
  const eligible = eligibleGarments(items, options, weather, offset)
  const refinementOriginal = refinement
    ? items.filter((item) => refinement.currentIds.includes(item.id))
    : []
  const eligibleIds = refinement
    ? new Set(eligible.map((item) => item.id))
    : undefined
  feedback = feedbackForOccasion(feedback, options.occasion)
  const personal = createPersonalizationScorer(items, preferences, feedback)
  const profile =
    preferences.styleProfile?.status === 'completed'
      ? preferences.styleProfile
      : undefined
  const variety = profile?.variety ?? 'balanced'
  const change = variety === 'familiar' ? 0.35 : variety === 'explore' ? 1.5 : 1
  const compatibility = createCompatibilityScorer(feedback)
  // Compared by combination: an entry's id also names its occasion.
  const rejected = new Set(
    feedback
      .filter((entry) => entry.verdict === 'rejected')
      .map((entry) => outfitKey(entry.garmentIds)),
  )
  // Liked looks and pieces count a little less once the rating is old.
  const liked = new Map(
    feedback
      .filter((entry) => entry.verdict === 'liked')
      .map((entry) => [
        outfitKey(entry.garmentIds),
        ratingWeight(entry.updatedAt),
      ]),
  )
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
    offset - (refinement?.intent === 'warmer' ? 8 : 0),
  )
  // The date alone rules out sandals in winter, but does not ask for a jacket:
  // with the weather switched off, that takes a chosen season.
  const jacket =
    needs && (weather || refinement || options.season !== 'Alle')
      ? jacketNeed(needs)
      : { must: false, wanted: false, benefit: 0 }

  const strict = options.occasion === 'Büro' || options.occasion === 'Abend'
  const isBase = (item: Garment) => topLayer(item) === 'base'
  const isPullover = (item: Garment) => topLayer(item) === 'mid'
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
  if (history?.turn !== undefined && !refinement) {
    // Laundry stays in the order, so a wash day does not shuffle the turns.
    const wearable = eligibleGarments(
      items.map((item) =>
        item.inLaundry ? { ...item, inLaundry: false } : item,
      ),
      options,
      weather,
      offset,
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

  // Rank the whole wardrobe, then evaluate a preferred window first. A lazy
  // fallback below can still reach lower-ranked pieces after repeated rejections.
  function group(category: string): Garment[] {
    const locked = refinement?.lockedIds.find((id) =>
      items.some((item) => item.id === id && item.category === category),
    )
    const current = (item: Garment) =>
      !!refinement?.currentIds.includes(item.id)
    const inCategory = eligible.filter(
      (item) => item.category === category && (!locked || item.id === locked),
    )
    // No shorts in the snow while long trousers are clean. Accessories and
    // jackets that do not suit the day simply stay at home.
    const suited = inCategory.filter(
      (item) => current(item) || !unsuitable(item, needs),
    )
    const optional =
      category === 'Accessoires' || (category === 'Jacken' && !jacket.must)
    const usable = suited.length || optional ? suited : inCategory
    // A football jersey never goes to the office while anything else fits.
    const dressed = usable.filter(
      (item) => !tooCasualFor(item, options.occasion),
    )
    const rank = new Map(
      usable.map((item) => [
        item.id,
        taste(item) / 3 +
          dayScore(item) +
          (current(item) ? 1000 : 0) +
          noise(item.id, seed) * 0.4,
      ]),
    )
    return (dressed.length ? dressed : usable).sort(
      (a, b) => rank.get(b.id)! - rank.get(a.id)! || a.id.localeCompare(b.id),
    )
  }
  const allTops = group('Oberteile'),
    bottoms = group('Hosen'),
    shoes = group('Schuhe')
  // Pullovers go over a shirt (layers.ts): a pullover chosen as the top
  // gets the best shirt underneath; a shirt gets a pullover when it is cool.
  const shirts = allTops.filter(isBase)
  const pulloversByRank = allTops.filter(isPullover)
  // On a warm day a pullover stays in the wardrobe (shirts suffice).
  const cool = !!needs && pulloverDay(needs)
  const tops = needs && !cool && shirts.length ? shirts : allTops
  const dresses = group('Kleider'),
    jackets = group('Jacken'),
    accessories = group('Accessoires')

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
    // All normal score terms together stay below 100. Prefer the fewest
    // edits among variants that actually fulfil the requested change.
    if (refinement) score -= refinementChanges(selected, refinement) * 100
    return score
  }

  interface Look {
    selected: Garment[]
    key: string
    score: number
  }
  const candidates = new Map<string, Look>()
  const evaluatedBases = new Set<string>()
  const hadJacket = refinementOriginal.some(
    (item) => item.category === 'Jacken',
  )
  const layers: (Garment | undefined)[] = !jackets.length
    ? [undefined]
    : refinement
      ? jacket.wanted || hadJacket
        ? refinement.intent === 'warmer' || (hadJacket && jacket.wanted)
          ? jackets
          : [undefined, ...jackets]
        : [undefined]
      : jacket.must
        ? jackets
        : jacket.wanted
          ? [undefined, ...jackets]
          : [undefined]
  // Accessory sets: one piece or a sensible mix (accessories.ts).
  const wantsAccessory = options.includeAccessory && accessories.length > 0
  const extras: Garment[][] = wantsAccessory
    ? accessorySets(accessories, refinement ? 3 : 6)
    : [[]]

  /** The best complete version of a base: pullover, jacket and accessories. */
  function add(base: Garment[]): void {
    const baseKey = outfitKey(base.map((item) => item.id))
    if (evaluatedBases.has(baseKey)) return
    evaluatedBases.add(baseKey)
    const wearsShirt = base.some(isBase)
    const hasPullover = base.some(isPullover)
    const over: (Garment | undefined)[] =
      hasPullover && !wearsShirt && shirts.length
        ? shirts.slice(0, 3)
        : wearsShirt &&
            !hasPullover &&
            pulloversByRank.length &&
            (cool || refinement?.intent === 'warmer')
          ? [undefined, ...pulloversByRank.slice(0, 3)]
          : [undefined]
    function consider(pieces: Garment[], extra: Garment[]): Look | undefined {
      const selected = extra.length ? [...pieces, ...extra] : pieces
      if (
        refinement &&
        (!selected.every((item) => eligibleIds!.has(item.id)) ||
          !isCompleteOutfit(selected) ||
          !acceptsRefinement(refinementOriginal, selected, refinement))
      )
        return
      const key = outfitKey(selected.map((item) => item.id))
      if (rejected.has(key) || excluded.has(key)) return
      let score =
        rate(selected) +
        (variety === 'familiar' ? 5 : 3) * (liked.get(key) ?? 0)
      // A second or third accessory that fits finishes the outfit.
      if (extra.length > 1) score += 0.35 * (extra.length - 1)
      // The shirt under a pullover has to work on its own too, for when
      // the pullover comes off during the day.
      if (selected.some(isPullover) && selected.some(isBase))
        score +=
          0.6 *
          Math.min(
            0,
            compatibility(selected.filter((item) => !isPullover(item))).score -
              compatibility(selected).score,
          )
      score +=
        noise(key, seed) * (variety === 'explore' ? 0.8 : 0.35) -
        recentCombinationPenalty(key, history) * change
      return { selected, key, score }
    }
    const dressed: { pieces: Garment[]; score: number }[] = []
    for (const second of over)
      for (const layer of layers.slice(0, 5)) {
        const pieces = [
          ...base,
          ...(second ? [second] : []),
          ...(layer ? [layer] : []),
        ]
        dressed.push({ pieces, score: wantsAccessory ? rate(pieces) : 0 })
      }
    if (wantsAccessory) dressed.sort((a, b) => b.score - a.score)
    let winner: Look | undefined
    // Accessories only for the best layers; the order hardly ever changes.
    for (const { pieces } of wantsAccessory && !refinement
      ? dressed.slice(0, 2)
      : dressed)
      for (const extra of extras) {
        const look = consider(pieces, extra)
        if (
          look &&
          (!winner ||
            look.score > winner.score ||
            (look.score === winner.score && look.key < winner.key))
        )
          winner = look
      }
    // An accessory that only adds noise stays off.
    if (winner && wantsAccessory && !refinement)
      for (const { pieces } of dressed.slice(0, 2)) {
        const plain = consider(pieces, [])
        if (plain && plain.score > winner.score + 0.6) winner = plain
      }
    if (!winner) {
      // A distinct blocked key belongs to exactly one base. Searching until the
      // first valid extension costs at most the blocked extensions plus one;
      // it does not materialize the potentially large layer/accessory product.
      const singles = wantsAccessory ? accessories.map((item) => [item]) : [[]]
      extensions: for (const second of over)
        for (const layer of layers)
          for (const extra of singles) {
            winner = consider(
              [...base, ...(second ? [second] : []), ...(layer ? [layer] : [])],
              extra,
            )
            if (winner) break extensions
          }
    }
    if (!winner) return
    const known = candidates.get(winner.key)
    if (!known || winner.score > known.score) candidates.set(winner.key, winner)
  }
  if (refinement) {
    // Search every single-base-piece edit before the usual ranked window, even
    // for a low-ranked piece beyond its first 18. Current layers/extras sort first.
    const base = refinementOriginal
      .filter(
        (item) => item.category !== 'Jacken' && item.category !== 'Accessoires',
      )
      .sort(
        (a, b) =>
          (a.category === 'Schuhe' ? 2 : a.category === 'Hosen' ? 1 : 0) -
          (b.category === 'Schuhe' ? 2 : b.category === 'Hosen' ? 1 : 0),
      )
    add(base)
    for (const piece of base)
      for (const replacement of group(piece.category))
        add(base.map((item) => (item.id === piece.id ? replacement : item)))
  }
  // First tops with trousers, then the best of them with shoes, then only the
  // best bases with every layer. The full product would take seconds.
  const best = (looks: Garment[][], limit: number) =>
    looks
      .map((pieces) => ({ pieces, score: rate(pieces) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((look) => look.pieces)
  const pairs: Garment[][] = []
  for (const top of tops.slice(0, 18))
    for (const bottom of bottoms.slice(0, 18)) pairs.push([top, bottom])
  const cores = [
    ...best(pairs, BEST_PAIRS),
    ...dresses.slice(0, 18).map((dress) => [dress]),
  ]
  for (const base of best(
    cores.flatMap((core) => shoes.slice(0, 12).map((shoe) => [...core, shoe])),
    BEST_BASES,
  ))
    add(base)
  if (candidates.size < 3) {
    // Never claim the wardrobe is exhausted merely because its favourite first
    // 18 pieces were rejected. Stop after three feasible bases; every skipped
    // new base needs a distinct blocked combination (feedback is capped at 1000).
    remaining: for (const shoe of shoes) {
      for (const dress of dresses) {
        add([dress, shoe])
        if (candidates.size >= 3) break remaining
      }
      for (const top of tops)
        for (const bottom of bottoms) {
          add([top, bottom, shoe])
          if (candidates.size >= 3) break remaining
        }
    }
  }
  const open = [...candidates.values()].sort(
    (a, b) => b.score - a.score || a.key.localeCompare(b.key),
  )
  const results: Look[] = []
  // Prefer visibly different bases over three looks that only swap a shoe.
  while (open.length && results.length < 3) {
    let first = 0,
      bestScore = -Infinity
    for (let index = 0; index < open.length; index++) {
      const candidate = open[index]
      const overlap = results.length
        ? Math.max(
            ...results.map(
              (result) =>
                candidate.selected.filter((item) =>
                  result.selected.includes(item),
                ).length / candidate.selected.length,
            ),
          )
        : 0
      const score =
        candidate.score -
        overlap * (variety === 'familiar' ? 3 : variety === 'explore' ? 8 : 5)
      if (score > bestScore) {
        first = index
        bestScore = score
      }
    }
    results.push(open.splice(first, 1)[0])
  }
  return results.map(({ selected, key, score }) => ({
    key,
    garmentIds: selected.map((item) => item.id),
    score,
    reasons: explainLook({
      selected,
      items,
      options,
      preferences,
      weather,
      season,
      needs,
      offset,
      history,
      turns,
      jacketMissing: jacket.wanted && !jackets.length && !refinement,
      accessoryMissing: options.includeAccessory && !accessories.length,
      liked: liked.has(key),
      ratings: personal.observations,
      quieter: !!personal.summary.colorfulness,
      fit: compatibility(selected),
    }),
  }))
}
