import { db } from './db'
import { topLayer } from './layers'
import {
  occasionItemScore,
  outfitTone,
  patternHarmony,
  tooCasualFor,
} from './styling-rules'
import { dayNeeds, weatherScore } from './weather-fit'
import { recordSwap } from './swap-history'
import { createCompatibilityScorer } from './outfit-compatibility'
import { localDay } from './calendar'
import { comfortOffset, eligibleGarments } from './generator'
import {
  DEFAULT_PREFERENCES,
  isCompleteOutfit,
  outfitKey,
  type OutfitOptions,
  type OutfitFeedback,
  type Preferences,
} from './outfit-model'
import { recentPiecePenalty, type RecentWear } from './wear-history'
import type { Garment } from './model'
import { weatherFresh, type WeatherDay } from './weather'
import { UserFacingError } from './constraints'
import { saveOutfit } from './db'
import { saveCalendarEntry } from './calendar-db'
import {
  feedbackForOccasion,
  createPersonalizationScorer,
} from './personalization'
export function replacementChoices(
  items: Garment[],
  ids: string[],
  targetId: string,
  options: OutfitOptions,
  preferences: Preferences,
  feedback: OutfitFeedback[],
  weather?: WeatherDay,
  history?: RecentWear,
) {
  const target = items.find((item) => item.id === targetId)
  if (!target) return []
  feedback = feedbackForOccasion(feedback, options.occasion)
  const personal = createPersonalizationScorer(items, preferences, feedback)
  const compatibility = createCompatibilityScorer(feedback)
  const remaining = items.filter(
    (item) => ids.includes(item.id) && item.id !== targetId,
  )
  const rejected = new Set(
    feedback
      .filter((item) => item.verdict === 'rejected')
      // Ratings are stored per occasion; only the pieces matter here.
      .map((item) => outfitKey(item.garmentIds)),
  )
  const needs = dayNeeds(
    weather,
    options.season === 'Alle' ? undefined : options.season,
    comfortOffset(preferences.comfort),
  )
  const score = (item: Garment) => {
    const look = [...remaining, item]
    return (
      compatibility(look).score +
      personal.itemScore(item) +
      personal.lookScore(look) +
      weatherScore(item, needs) +
      occasionItemScore(item, options.occasion) +
      outfitTone(look, options.occasion).score +
      patternHarmony(look).score +
      (item.favorite ? 2 : 0) +
      (preferences.colors.includes(item.color) ? 2 : 0) +
      (options.style !== 'Alle' && item.styles.includes(options.style)
        ? 2
        : 0) -
      recentPiecePenalty(item.id, history)
    )
  }
  const all = eligibleGarments(items, options, weather)
  // Office and evening: no football jersey while something smarter exists.
  const dressed = all.filter(
    (item) =>
      item.category === target.category &&
      !tooCasualFor(item, options.occasion),
  )
  return (
    dressed.length > 1 || (dressed.length === 1 && dressed[0].id !== targetId)
      ? all.filter(
          (item) =>
            item.category !== target.category ||
            !tooCasualFor(item, options.occasion),
        )
      : all
  )
    .filter(
      (item) =>
        item.category === target.category &&
        // With shirt and pullover, a shirt is swapped for a shirt.
        (target.category !== 'Oberteile' ||
          !remaining.some((other) => other.category === 'Oberteile') ||
          topLayer(item) === topLayer(target)) &&
        !ids.includes(item.id) &&
        !rejected.has(
          outfitKey(ids.map((id) => (id === targetId ? item.id : id))),
        ),
    )
    .map((item) => ({ item, score: score(item) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.item.name.localeCompare(b.item.name, 'de') ||
        a.item.id.localeCompare(b.item.id),
    )
    .map((entry) => entry.item)
}
export async function swapDailyPiece(
  input: {
    day: string
    ids: string[]
    targetId: string
    replacementId: string
    options: OutfitOptions
    expectedEntry: string | null
    expectedSelection: string | null
  },
  database = db,
): Promise<void> {
  if (input.day !== localDay())
    throw new UserFacingError(
      'Einzelne Teile kannst du im heutigen, noch nicht getragenen Outfit tauschen.',
    )
  await database.transaction(
    'rw',
    [
      database.garments,
      database.preferences,
      database.calendar,
      database.outfits,
      database.feedback,
      database.weather,
    ],
    async () => {
      const preferences =
        (await database.preferences.get('personal')) ?? DEFAULT_PREFERENCES
      const entry = await database.calendar.get(input.day)
      if (
        (entry?.updatedAt ?? null) !== input.expectedEntry ||
        entry?.status === 'worn'
      )
        throw new UserFacingError(
          'Der Tag wurde inzwischen geändert. Öffne das Outfit erneut.',
        )
      const selection =
        preferences.dailySelection?.day === input.day
          ? preferences.dailySelection
          : undefined
      if ((selection?.updatedAt ?? null) !== input.expectedSelection)
        throw new UserFacingError(
          'Deine Tagesauswahl wurde inzwischen geändert. Öffne das Outfit erneut.',
        )
      if (entry) {
        const original = await database.outfits.get(entry.outfitId)
        if (
          !original ||
          outfitKey(original.garmentIds) !== outfitKey(input.ids)
        )
          throw new UserFacingError('Dieses Outfit wurde inzwischen geändert.')
      } else if (
        selection &&
        outfitKey(selection.garmentIds) !== outfitKey(input.ids)
      )
        throw new UserFacingError(
          'Deine Tagesauswahl wurde inzwischen geändert.',
        )
      const items = await database.garments.toArray(),
        feedback = await database.feedback.toArray(),
        savedWeather = await database.weather.get('local')
      const weather =
        preferences.useWeather !== false &&
        savedWeather &&
        weatherFresh(savedWeather.report)
          ? savedWeather.report.days.find((item) => item.day === input.day)
          : undefined
      if (
        !replacementChoices(
          items,
          input.ids,
          input.targetId,
          input.options,
          preferences,
          feedback,
          weather,
        ).some((item) => item.id === input.replacementId)
      )
        throw new UserFacingError(
          'Diese Alternative ist nicht mehr verfügbar oder passt nicht zur Auswahl.',
        )
      const ids = input.ids.map((id) =>
        id === input.targetId ? input.replacementId : id,
      )
      const selected = ids.flatMap(
        (id) => items.find((item) => item.id === id) ?? [],
      )
      if (
        !input.ids.includes(input.targetId) ||
        selected.length !== ids.length ||
        !isCompleteOutfit(selected)
      )
        throw new UserFacingError(
          'Ein Stück fehlt oder die Kategorien haben sich geändert.',
        )
      const updatedAt = new Date(
        Math.max(Date.now(), Date.parse(preferences.updatedAt) + 1),
      ).toISOString()
      // The next suggestions learn from what was exchanged.
      const swaps = recordSwap(preferences.swaps, {
        day: input.day,
        out: input.targetId,
        in: input.replacementId,
      })
      if (entry) {
        const outfitId = await saveOutfit(ids, input.options, database)
        await saveCalendarEntry(
          { ...entry, outfitId, occasion: input.options.occasion },
          entry.updatedAt,
          database,
        )
        await database.preferences.put({
          ...preferences,
          swaps,
          dailySelection: undefined,
          updatedAt,
        })
      } else
        await database.preferences.put({
          ...preferences,
          swaps,
          dailySelection: {
            day: input.day,
            garmentIds: ids,
            options: input.options,
            updatedAt,
          },
          updatedAt,
        })
    },
  )
}
