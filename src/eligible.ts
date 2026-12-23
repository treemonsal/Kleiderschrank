import type { Garment } from './model'
import type { OutfitOptions, Preferences } from './outfit-model'
import type { WeatherDay } from './weather'

/** Perceived temperature shift: people who feel cold need layers earlier. */
export function comfortOffset(comfort: Preferences['comfort']): number {
  return comfort === 'cold' ? -4 : comfort === 'warm' ? 3 : 0
}
/**
 * Pieces that may be worn at all: clean, not sorted out, right season and
 * dress code. The temperature feeling is asked for on purpose: whoever leaves
 * it out would refuse an outfit the app itself has just suggested.
 */
export function eligibleGarments(
  items: Garment[],
  options: OutfitOptions,
  weather: WeatherDay | undefined,
  comfort: Preferences['comfort'],
): Garment[] {
  const offset = comfortOffset(comfort)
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
