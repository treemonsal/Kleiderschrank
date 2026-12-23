import { accessoryKind } from './accessories'
import { topLayer } from './layers'
import type { Garment, Season, Warmth } from './model'
import type { WeatherDay } from './weather'

/**
 * What a day asks for and whether a piece suits it. Only recorded details
 * count: the warmth, the seasons and clear words in the name („Winterjacke“,
 * „kurze Hose“, „Sandalen“). Whatever stays open is treated as neutral.
 */
export interface DayNeeds {
  /** Felt °C, shifted by the personal temperature feeling. */
  low: number
  high: number
  mean: number
  /** Rain or snow is likely. */
  wet: boolean
  snow: boolean
  /** False when only the season is known, not a forecast. */
  forecast: boolean
}

type Piece = Pick<Garment, 'category' | 'name' | 'seasons'> &
  Partial<Pick<Garment, 'warmth' | 'color' | 'layer'>>

/** Rough days per season, only used without a forecast. */
const TYPICAL: Record<Season, [number, number]> = {
  Winter: [-1, 5],
  Frühling: [6, 15],
  Sommer: [15, 25],
  Herbst: [6, 14],
}

export function dayNeeds(
  weather: WeatherDay | undefined,
  season: Season | undefined,
  offset = 0,
): DayNeeds | undefined {
  if (!weather && !season) return undefined
  const [min, max] = weather ? [weather.min, weather.max] : TYPICAL[season!]
  const low = min + offset,
    high = max + offset
  const code = weather?.code ?? 0
  const wet = !!weather && weather.rain >= 50
  return {
    low,
    high,
    mean: (low + high) / 2,
    wet,
    snow: wet && ((code >= 71 && code <= 77) || code === 85 || code === 86),
    forecast: !!weather,
  }
}

const SHORT = /shorts?\b|kurze? (hose|jeans|chino)|bermuda|bade(hose|short)/i
const SLEEVELESS = /tank ?top|träger|spaghetti|ärmellos|bikini/i
const OPEN =
  /sandal|flip ?flop|zehentrenner|badelatsch|schlappen|pantolette|adilette|birkenstock|crocs|peep ?toe/i
const BOOTS = /stiefel|\bboots?\b|winterschuh|wanderschuh|bergschuh/i
const DELICATE =
  /wildleder|velours|suede|canvas|stoffschuh|espadrille|ballerina|pumps|samt|satin|seide/i
const RAINPROOF =
  /regen|gummistiefel|wasserdicht|wasserfest|hardshell|gore|friesennerz/i
/** Not made for rain as the outer layer; wool only soaks up slowly. */
const RAIN_SHY = /blazer|sakko|jeansjacke|denim|leder|velours|strick/i
const RAIN_HARDY = /winterjacke|parka|skijacke|softshell|trench|outdoor/i
const LIGHT =
  /sommer|leinen|jeansjacke|denim|windjacke|windbreaker|regenjacke|blazer|sakko|overshirt|hemdjacke|kurzarm|t-?shirt|polo/i
const WARM =
  /winter|daunen|puffer|parka|wollmantel|gefüttert|lammfell|thermo|schnee|skijacke|skihose|strick|woll|fleece|rollkragen|kaschmir/i

/** Recorded warmth first, then clear words, then a single recorded season. */
export function knownWarmth(item: Piece): Warmth | undefined {
  if (item.warmth) return item.warmth
  if (WARM.test(item.name)) return 3
  if (
    (item.category === 'Hosen' && SHORT.test(item.name)) ||
    SLEEVELESS.test(item.name) ||
    LIGHT.test(item.name)
  )
    return 1
  if (item.seasons.length === 1)
    return item.seasons[0] === 'Winter'
      ? 3
      : item.seasons[0] === 'Sommer'
        ? 1
        : undefined
  return undefined
}

export const isShort = (item: Piece) =>
  item.category === 'Hosen' && SHORT.test(item.name)
export const isRainproof = (item: Piece) =>
  RAINPROOF.test(item.name) ||
  (item.category === 'Schuhe' && BOOTS.test(item.name))
const coldOnly = (item: Piece) =>
  item.seasons.length > 0 &&
  item.seasons.every((season) => season === 'Herbst' || season === 'Winter')
const summerOnly = (item: Piece) =>
  item.seasons.length === 1 && item.seasons[0] === 'Sommer'

type AccessoryUse = 'cold' | 'sun' | 'rain' | undefined
function accessoryUse(item: Piece): AccessoryUse {
  if (/schirm/i.test(item.name) && !/schirmmütze/i.test(item.name))
    return 'rain'
  if (/sonnen|stroh/i.test(item.name)) return 'sun'
  const kind = accessoryKind(item)
  if (
    /handschuh|fäustling|ohrenschützer|beanie|pudel/i.test(item.name) ||
    (kind === 'headwear' &&
      /mütze|muetze|stirnband/i.test(item.name) &&
      !/schirm|baseball/i.test(item.name)) ||
    (kind === 'scarf' && /schal/i.test(item.name))
  )
    return 'cold'
  return summerOnly(item) ? 'sun' : coldOnly(item) ? 'cold' : undefined
}

/**
 * Clearly wrong for the day: shorts in the cold, sandals in the rain, a down
 * jacket in the warmth, a woolly hat in summer. The generator leaves such a
 * piece out while something else is there.
 */
export function unsuitable(item: Piece, needs: DayNeeds | undefined): boolean {
  if (!needs) return false
  const { mean, high, wet } = needs
  const warmth = knownWarmth(item)
  switch (item.category) {
    case 'Hosen':
      return isShort(item)
        ? mean < 16 || (wet && mean < 20)
        : warmth === 3 && mean >= 20
    case 'Oberteile':
      return topLayer(item) === 'mid'
        ? mean >= 18 || high >= 23
        : warmth === 3 && mean >= 18
    case 'Kleider':
      return warmth === 3 ? mean >= 18 : warmth === 1 && mean < 7
    case 'Jacken':
      return warmth === 3 ? mean >= 14 : warmth === 1 && mean <= 5
    case 'Schuhe':
      return OPEN.test(item.name)
        ? mean < 15 || wet
        : summerOnly(item)
          ? mean < 10
          : mean >= 18 && (warmth === 3 || coldOnly(item))
    case 'Accessoires': {
      const use = accessoryUse(item)
      return use === 'cold'
        ? mean >= 9
        : use === 'sun'
          ? wet || mean < 8
          : use === 'rain' && !wet
    }
  }
}

/** Piece level: how well it suits the day; 0 when nothing is recorded. */
export function weatherScore(item: Piece, needs: DayNeeds | undefined): number {
  if (!needs) return 0
  const { mean, high, wet } = needs
  const warmth = knownWarmth(item)
  let score = unsuitable(item, needs) ? -3 : 0
  if (item.category === 'Jacken') {
    const target = mean <= 5 ? 3 : mean <= 11 ? 2.5 : mean <= 16 ? 1.75 : 1
    if (warmth) score += 0.9 - 1.7 * Math.abs(warmth - target)
    else if (mean <= 5 && item.seasons.length)
      score += item.seasons.includes('Winter') ? 0.6 : -1.4
    else if (mean <= 3 && /trench/i.test(item.name)) score -= 1.5
    // A blazer keeps nobody warm in the cold, whatever is recorded.
    if (mean <= 9 && /blazer|sakko/i.test(item.name)) score -= 1.5
    if (wet)
      score += isRainproof(item)
        ? 1.8
        : RAIN_SHY.test(item.name) || DELICATE.test(item.name)
          ? -1.5
          : RAIN_HARDY.test(item.name)
            ? 0.8
            : /woll|filz/i.test(item.name)
              ? -0.6
              : 0
  } else if (item.category === 'Schuhe') {
    const boots = BOOTS.test(item.name)
    if (wet || mean <= 3) {
      if (boots || RAINPROOF.test(item.name)) score += 1.8
      else if (DELICATE.test(item.name)) score -= 1.5
      else if (wet && /leder|loafer|mokassin/i.test(item.name)) score -= 0.8
      else if (item.color === 'Weiss' || item.color === 'Beige') score -= 0.8
    }
    if (boots && mean >= 18) score -= 1.2
    if (OPEN.test(item.name) && !wet && high >= 25) score += 0.6
  } else if (item.category === 'Hosen') {
    if (isShort(item)) score += high >= 25 && !wet ? 1.6 : mean < 18 ? -0.8 : 0
    else if (warmth === 3) score += mean <= 5 ? 0.6 : mean >= 14 ? -1 : 0
    else if (warmth === 1) score += mean <= 8 ? -1.4 : mean >= 20 ? 0.6 : 0
  } else if (item.category === 'Kleider') {
    if (warmth) {
      const target = mean <= 8 ? 3 : mean <= 17 ? 2 : 1
      score += 0.6 - 0.9 * Math.abs(warmth - target)
    } else if (mean <= 5) score -= 0.8
  } else if (item.category === 'Oberteile') {
    if (topLayer(item) === 'mid') {
      if (warmth === 3) score += mean <= 6 ? 0.5 : mean >= 13 ? -0.8 : 0
    } else if (SLEEVELESS.test(item.name)) score += mean < 14 ? -0.8 : 0
    else if (mean >= 22 && warmth === 2) score -= 0.8
  } else {
    const use = accessoryUse(item)
    if (use === 'cold') score += mean <= 5 ? 1.6 : 0.4
    else if (use === 'rain') score += 1
    else if (use === 'sun') score += high >= 20 ? 0.8 : -0.4
  }
  return score
}

/** Is a jacket a must, a choice (with this much benefit) or too much? */
export function jacketNeed(needs: DayNeeds): {
  must: boolean
  wanted: boolean
  benefit: number
} {
  const { mean, low, wet } = needs
  const must = mean < 12
  return {
    must,
    wanted: must || mean < 16.5 || low < 12 || (wet && mean < 20),
    benefit:
      Math.max(-0.5, Math.min(2, (16.5 - mean) * 0.4 + 0.4)) + (wet ? 0.6 : 0),
  }
}

/** A pullover belongs over the shirt on cool days only. */
export const pulloverDay = (needs: DayNeeds) =>
  needs.mean < 18 && needs.high < 23

/** Look level: is the upper body warm enough, or wrapped up too much? */
export function layerScore(items: Piece[], needs: DayNeeds | undefined) {
  if (!needs) return 0
  const { mean } = needs
  const pullover = items.some((item) => topLayer(item) === 'mid')
  if (mean < 10) {
    const warm =
      pullover ||
      items.some(
        (item) =>
          (item.category === 'Oberteile' || item.category === 'Kleider') &&
          (knownWarmth(item) ?? 0) >= 2,
      )
    return warm ? 0.5 : mean < 4 ? -3 : -2
  }
  if (!pullover) return 0
  return mean < 14 ? 0.3 : -0.5
}
