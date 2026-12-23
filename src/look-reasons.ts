import { effectiveColor } from './color-harmony'
import { topLayer } from './layers'
import type { Garment, Season } from './model'
import type { OutfitOptions, Preferences } from './outfit-model'
import type { createCompatibilityScorer } from './outfit-compatibility'
import type { Turn } from './rotation'
import {
  occasionLookScore,
  patternHarmony,
  outfitTone,
  wornTogetherScore,
} from './styling-rules'
import type { RecentWear } from './wear-history'
import type { WeatherDay } from './weather'
import {
  isRainproof,
  unsuitable,
  weatherScore,
  type DayNeeds,
} from './weather-fit'

/** A few sentences are read, a wall of text is not. */
export const MAX_REASONS = 4
const NEUTRALS = ['Schwarz', 'Weiss', 'Grau', 'Beige', 'Braun', 'Denim']

const list = (words: string[]) =>
  words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} und ${words.at(-1)}`

function colorSentence(items: Garment[]): string {
  const colors = [...new Set(items.map(effectiveColor).filter(Boolean))]
  const calm = colors.filter((color) => NEUTRALS.includes(color))
  const accents = colors.filter((color) => !NEUTRALS.includes(color))
  if (!accents.length)
    return calm.length > 1
      ? `${list(calm)} bleiben neutral und ruhig.`
      : `Alles in ${calm[0]}, ruhig und schlicht.`
  if (accents.length === 1)
    return calm.length
      ? `${list(calm)} als Basis, ${accents[0]} als Akzent.`
      : `Alles in ${accents[0]}.`
  return `${list(accents)} machen das Outfit bewusst lebhafter.`
}

function weatherSentence(
  items: Garment[],
  weather: WeatherDay,
  needs: DayNeeds,
): string {
  const range = `${Math.round(weather.min)} bis ${Math.round(weather.max)} °C`
  const sky = needs.snow
    ? ', Schnee ist möglich'
    : needs.wet
      ? ', Regen ist möglich'
      : ''
  const fitting = items
    .map((item) => ({ item, score: weatherScore(item, needs) }))
    .filter(({ score }) => score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(({ item }) => item.name)
  const open =
    needs.wet &&
    items.some(
      (item) =>
        (item.category === 'Schuhe' || item.category === 'Jacken') &&
        !isRainproof(item),
    )
  return (
    `${range}${sky}${fitting.length ? `: ${list(fitting)} ${fitting.length > 1 ? 'passen' : 'passt'} dazu` : ''}.` +
    (open ? ' Prüfe selbst, ob Jacke und Schuhe dicht sind.' : '')
  )
}

/**
 * Why this outfit, in the order of what matters: honest gaps first, then the
 * weather, the person's own ratings, colours, occasion and variety.
 */
export function explainLook({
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
  jacketMissing,
  accessoryMissing,
  liked,
  ratings,
  quieter,
  fit,
}: {
  selected: Garment[]
  items: Garment[]
  options: OutfitOptions
  preferences: Preferences
  weather?: WeatherDay
  season: Season
  needs?: DayNeeds
  offset: number
  history?: RecentWear
  turns: Map<string, Turn>
  jacketMissing: boolean
  accessoryMissing: boolean
  liked: boolean
  ratings: number
  quieter: boolean
  fit: ReturnType<ReturnType<typeof createCompatibilityScorer>>
}): string[] {
  const reasons: string[] = []
  const say = (text: string | false | undefined) => {
    if (text) reasons.push(text)
  }
  const profile =
    preferences.styleProfile?.status === 'completed'
      ? preferences.styleProfile
      : undefined
  const names = (pieces: Garment[]) => list(pieces.map((item) => item.name))
  const wrong = selected.filter((item) => unsuitable(item, needs))
  say(
    jacketMissing &&
      (weather
        ? needs?.wet && needs.mean >= 12
          ? 'Eine passende Jacke fehlt für den Regen.'
          : 'Eine passende Jacke fehlt für die kühlere Vorhersage. Prüfe die Wärme selbst.'
        : 'Eine passende Jacke fehlt. Prüfe die Wärme selbst; Wetter ist nicht aktiviert.'),
  )
  say(
    wrong.length > 0 &&
      `Für diesen Tag fehlt eine Alternative zu ${names(wrong)}.`,
  )
  say(weather && needs && weatherSentence(selected, weather, needs))
  say(
    !!weather &&
      !!offset &&
      (offset < 0
        ? 'Du frierst schnell: Schichten kommen früher dazu.'
        : 'Dir ist schnell warm: Schichten kommen später dazu.'),
  )
  say(liked && 'Diese Kombination hat dir bereits gefallen.')
  say(
    fit.familiar &&
      'Einige dieser Stücke hast du bereits zusammen positiv bewertet.',
  )
  say(
    selected.some((item) => topLayer(item) === 'mid') &&
      selected.some((item) => topLayer(item) === 'base') &&
      'Der Pullover kommt über das Shirt; das Shirt passt auch allein zu Hose und Schuhen.',
  )
  // Clashes are named, never glossed over.
  const dressCode = occasionLookScore(selected, options.occasion)
  const shoe = outfitTone(selected)
  const pattern = patternHarmony(selected)
  say(fit.colorScore < 0 && fit.colorNote)
  say(dressCode.score < 0 && dressCode.note)
  say(shoe.score < 0 && shoe.note)
  say(pattern.score < 0 && pattern.note)
  say(
    selected.some((item) => profile?.avoidColors.includes(item.color)) &&
      'Eine Farbe, die du seltener möchtest, ist hier enthalten, weil die Auswahl klein ist.',
  )
  say(
    wornTogetherScore(selected, history?.together) > 0 &&
      'Einige dieser Stücke hast du schon zusammen getragen.',
  )
  say(
    selected.every((item) => item.color)
      ? colorSentence(selected)
      : 'Farbangaben fehlen teilweise; die Harmonie bitte selbst prüfen.',
  )
  say(
    pattern.score > 0
      ? pattern.note
      : fit.colorScore > 0.5
        ? fit.colorNote
        : undefined,
  )
  say(dressCode.score >= 0 && dressCode.note)
  // Variety: who had a break, who waited.
  const core = selected.filter(
    (item) =>
      item.category !== 'Schuhe' &&
      item.category !== 'Jacken' &&
      item.category !== 'Accessoires',
  )
  const waited = history?.last?.size
    ? core.filter((item) => (history.last!.get(item.id) ?? 181) >= 14)
    : []
  const paused = items.filter(
    (item) =>
      history?.pieces.get(item.id) === 1 &&
      !selected.includes(item) &&
      !item.archivedAt &&
      (item.category === 'Oberteile' ||
        item.category === 'Hosen' ||
        item.category === 'Kleider'),
  )
  say(
    waited.length > 0 &&
      `${names(waited.slice(0, 2))} ${waited.length > 1 ? 'waren' : 'war'} länger nicht dran.`,
  )
  say(
    !waited.length &&
      paused.length > 0 &&
      `${names(paused.slice(0, 2))} ${paused.length > 1 ? 'haben' : 'hat'} nach gestern Pause.`,
  )
  say(
    !history?.last?.size &&
      core.some((item) => (turns.get(item.id)?.due ?? 0) > 0) &&
      'Oberteile und Hosen wechseln sich täglich ab.',
  )
  say(shoe.score > 0 && shoe.note)
  say(
    selected.some((item) => item.favorite) &&
      `Mit deinem Lieblingsstück ${selected.find((item) => item.favorite)!.name}.`,
  )
  say(
    quieter
      ? 'Nach deinem Feedback „Zu auffällig“ zählen ruhige Farben mehr.'
      : ratings > 0 && 'Deine Bewertungen zählen mit.',
  )
  say(!weather && !!needs && `Für den ${season} gewählt, ohne Wetterdaten.`)
  say(accessoryMissing && 'Für diese Auswahl ist kein passendes Accessoire da.')
  return reasons.slice(0, MAX_REASONS)
}
