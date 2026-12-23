import type { WeatherDay } from './weather'

/** What Knopf puts on. Everything here is also advice for the person. */
export type Gear =
  'Sonnenbrille' | 'Sonnenhut' | 'Schirm' | 'Schal' | 'Mütze' | 'Handschuhe'

export const isSnow = (code: number) =>
  (code >= 71 && code <= 77) || code === 85 || code === 86

/**
 * Follows the same line as the outfit suggestions: wet from 50 % on. The scarf
 * goes by the mean of the day, the hat and gloves by real cold, the glasses
 * need a sky that is mostly clear.
 */
export function gearFor(day: WeatherDay | undefined): Gear[] {
  if (!day) return []
  const mean = (day.min + day.max) / 2
  const wet = day.rain >= 50
  const snow = wet && isSnow(day.code)
  const gear: Gear[] = []
  if (mean <= 4 || snow) gear.push('Mütze')
  if (mean <= 10 || snow) gear.push('Schal')
  if (day.max <= 2 || snow) gear.push('Handschuhe')
  if (wet && !snow) gear.push('Schirm')
  if (!wet && day.code <= 1 && mean > 10) {
    if (day.max >= 27) gear.push('Sonnenhut')
    gear.push('Sonnenbrille')
  }
  return gear
}

export function gearLabel(gear: Gear[]): string {
  if (gear.length < 2) return gear[0] ?? ''
  return `${gear.slice(0, -1).join(', ')} und ${gear[gear.length - 1]}`
}
