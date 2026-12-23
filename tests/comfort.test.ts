import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { localDay } from '../src/calendar'
import { chooseLookForToday } from '../src/daily-choice'
import { chooseDailyOutfit } from '../src/daily-outfit'
import { WardrobeDatabase } from '../src/db'
import { generateOutfits } from '../src/generator'
import { replacementChoices } from '../src/outfit-customization'
import type { Garment } from '../src/model'
import {
  DEFAULT_OUTFIT_OPTIONS,
  DEFAULT_PREFERENCES,
} from '../src/outfit-model'
import type { WeatherDay } from '../src/weather'

const piece = (id: string, category: Garment['category']): Garment => ({
  id,
  name: id,
  category,
  color: 'Weiss',
  brand: '',
  seasons: [],
  styles: [],
  notes: '',
  favorite: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})
const items = [
  piece('top', 'Oberteile'),
  piece('pants', 'Hosen'),
  piece('shoes', 'Schuhe'),
  piece('jacket', 'Jacken'),
]
const mild = {
  day: '2026-10-24',
  min: 16,
  max: 21,
  code: 1,
  rain: 0,
} as WeatherDay

describe('Temperaturempfinden', () => {
  it('ergänzt bei 16 °C nur für Frierende eine Jacke', () => {
    const normal = generateOutfits(
      items,
      DEFAULT_OUTFIT_OPTIONS,
      DEFAULT_PREFERENCES,
      [],
      0,
      mild,
    )
    const cold = generateOutfits(
      items,
      DEFAULT_OUTFIT_OPTIONS,
      { ...DEFAULT_PREFERENCES, comfort: 'cold' },
      [],
      0,
      mild,
    )
    expect(normal[0].garmentIds).not.toContain('jacket')
    expect(cold[0].garmentIds).toContain('jacket')
    expect(cold[0].reasons.join(' ')).toMatch(/frierst schnell/)
  })
  // 9 °C feel like 12 to somebody who is quickly warm: a summer shirt is
  // allowed, everywhere and not only in the suggestion.
  const summer = {
    ...piece('summer', 'Oberteile'),
    seasons: ['Sommer'],
  } as Garment
  const warm = { ...DEFAULT_PREFERENCES, comfort: 'warm' } as const
  const cool = (day: string) => ({ ...mild, day, min: 4, max: 9 })
  const wardrobe = [summer, piece('pants', 'Hosen'), piece('shoes', 'Schuhe')]
  const look = ['summer', 'pants', 'shoes']
  it('nimmt das vorgeschlagene Outfit auch als Tagesauswahl an und behält sie', async () => {
    const day = localDay()
    const [suggested] = generateOutfits(
      wardrobe,
      DEFAULT_OUTFIT_OPTIONS,
      warm,
      [],
      0,
      cool(day),
    )
    expect([...suggested.garmentIds].sort()).toEqual([...look].sort())
    const db = new WardrobeDatabase(`comfort-${crypto.randomUUID()}`)
    try {
      await db.garments.bulkAdd(wardrobe)
      await db.preferences.put({ ...warm })
      await db.weather.put({
        id: 'local',
        location: { name: 'Zürich', latitude: 47.37, longitude: 8.54 },
        report: { fetchedAt: new Date().toISOString(), days: [cool(day)] },
        updatedAt: new Date().toISOString(),
      } as never)
      await chooseLookForToday(
        {
          garmentIds: suggested.garmentIds,
          options: DEFAULT_OUTFIT_OPTIONS,
          versions: wardrobe.map(({ id, updatedAt }) => ({ id, updatedAt })),
        },
        db,
      )
      const preferences = (await db.preferences.get('personal'))!
      const shown = chooseDailyOutfit(
        wardrobe,
        preferences,
        [],
        [],
        [],
        day,
        cool(day),
      )
      expect(shown.customized).toBe(true)
      expect(shown.garmentIds).toEqual(suggested.garmentIds)
    } finally {
      db.close()
      await Dexie.delete(db.name)
    }
  })
  it('bietet beim Tauschen dieselben Stücke an wie der Vorschlag', () => {
    const choices = (comfort?: 'warm') =>
      replacementChoices(
        [...wardrobe, piece('top', 'Oberteile')],
        ['top', 'pants', 'shoes'],
        'top',
        DEFAULT_OUTFIT_OPTIONS,
        { ...DEFAULT_PREFERENCES, comfort },
        [],
        cool('2026-10-24'),
      ).map((item) => item.id)
    expect(choices('warm')).toEqual(['summer'])
    expect(choices()).toEqual([])
  })
})
