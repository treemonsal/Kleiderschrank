import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import {
  createDatabaseBackup,
  importFullBackup,
  parseFullBackup,
} from '../src/backup'
import { localDay, shiftDay } from '../src/calendar'
import { chooseDailyOutfit } from '../src/daily-outfit'
import { WardrobeDatabase, deleteGarment } from '../src/db'
import { generateOutfits } from '../src/generator'
import type { Garment } from '../src/model'
import { replacementChoices, swapDailyPiece } from '../src/outfit-customization'
import {
  DEFAULT_OUTFIT_OPTIONS,
  DEFAULT_PREFERENCES,
  feedbackKey,
  type OutfitFeedback,
  type OutfitOptions,
  type Preferences,
} from '../src/outfit-model'
import { rotation } from '../src/rotation'
import {
  MAX_SWAPS,
  mergeSwaps,
  parseSwaps,
  recordSwap,
  swapScores,
} from '../src/swap-history'
import type { WeatherDay } from '../src/weather'

const stamp = '2026-01-01T00:00:00.000Z'
const piece = (
  name: string,
  category: Garment['category'],
  color = 'Schwarz',
  extra: Partial<Garment> = {},
): Garment => ({
  id: name,
  name,
  category,
  color,
  brand: '',
  seasons: [],
  styles: [],
  notes: '',
  favorite: false,
  createdAt: stamp,
  updatedAt: stamp,
  ...extra,
})
const day = (
  min: number,
  max: number,
  extra: Partial<WeatherDay> = {},
): WeatherDay => ({ day: '2026-11-16', min, max, rain: 0, code: 1, ...extra })
const wardrobe = [
  piece('Weisses Hemd', 'Oberteile', 'Weiss'),
  piece('Blaues Hemd', 'Oberteile', 'Blau'),
  piece('Graues T-Shirt', 'Oberteile', 'Grau'),
  piece('Schwarzes T-Shirt', 'Oberteile'),
  piece('Dunkelblauer Strickpullover', 'Oberteile', 'Blau'),
  piece('Grauer Wollpullover', 'Oberteile', 'Grau'),
  piece('Beige Chino', 'Hosen', 'Beige'),
  piece('Blaue Jeans', 'Hosen', 'Blau'),
  piece('Graue Stoffhose', 'Hosen', 'Grau'),
  piece('Kurze Hose', 'Hosen', 'Beige'),
  piece('Weisse Sneaker', 'Schuhe', 'Weiss'),
  piece('Schwarze Stiefel', 'Schuhe'),
  piece('Sandalen', 'Schuhe', 'Braun'),
  piece('Jeansjacke', 'Jacken', 'Blau'),
  piece('Schwarze Winterjacke', 'Jacken'),
  piece('Regenjacke', 'Jacken', 'Grau'),
  piece('Sonnenbrille', 'Accessoires'),
  piece('Graue Wollmütze', 'Accessoires', 'Grau'),
]
function suggest(
  items: Garment[],
  weather?: WeatherDay,
  options: Partial<OutfitOptions> = {},
  preferences: Preferences = DEFAULT_PREFERENCES,
  feedback: OutfitFeedback[] = [],
) {
  return generateOutfits(
    items,
    { ...DEFAULT_OUTFIT_OPTIONS, ...options },
    preferences,
    feedback,
    0,
    weather,
  )[0]
}
const daily = (
  date: string,
  items = wardrobe,
  weather?: WeatherDay,
  preferences: Preferences = DEFAULT_PREFERENCES,
) => chooseDailyOutfit(items, preferences, [], [], [], date, weather)

describe('Abwechslung ohne Bestätigung im Journal', () => {
  const days = Array.from({ length: 14 }, (_, i) => shiftDay('2026-09-07', i)!)
  const looks = days.map((date) =>
    daily(date, wardrobe, day(9, 16, { day: date })),
  )
  const core = looks.map((look) =>
    look.garmentIds.filter((id) =>
      ['Oberteile', 'Hosen'].includes(
        wardrobe.find((item) => item.id === id)!.category,
      ),
    ),
  )

  it('wiederholt Oberteil und Hose nicht am nächsten Tag', () => {
    for (let i = 1; i < core.length; i++)
      expect(core[i].filter((id) => core[i - 1].includes(id))).toEqual([])
  })
  it('holt in zwei Wochen jedes passende Hemd und jede lange Hose hervor', () => {
    const used = new Set(core.flat())
    for (const id of [
      'Weisses Hemd',
      'Blaues Hemd',
      'Graues T-Shirt',
      'Schwarzes T-Shirt',
      'Beige Chino',
      'Blaue Jeans',
      'Graue Stoffhose',
    ])
      expect(used).toContain(id)
  })
  it('bleibt am selben Tag gleich', () => {
    expect(daily(days[3]).garmentIds).toEqual(daily(days[3]).garmentIds)
  })
  it('lässt jede Gruppe nach ihrem Tag ruhen', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const free = (step: number) =>
      [...rotation(ids, step)]
        .filter(([, turn]) => turn.rest === 0)
        .map(([id]) => id)
    for (let step = 0; step < 6; step++)
      expect(free(step).some((id) => free(step + 1).includes(id))).toBe(false)
    expect(new Set([0, 1, 2].flatMap(free)).size).toBe(6)
  })
})

describe('Wettertauglich von Kopf bis Fuss', () => {
  it('bei Schnee: Stiefel, Winterjacke, Pullover, keine Sonnenbrille', () => {
    const look = suggest(wardrobe, day(-5, -1, { rain: 90, code: 73 }))
    expect(look.garmentIds).toContain('Schwarze Stiefel')
    expect(look.garmentIds).toContain('Schwarze Winterjacke')
    expect(look.garmentIds.some((id) => /pullover/.test(id))).toBe(true)
    expect(look.garmentIds).not.toContain('Kurze Hose')
    expect(look.garmentIds).not.toContain('Sonnenbrille')
  })
  it('bei mildem Regen: Regenjacke statt Jeansjacke, geschlossene Schuhe', () => {
    const look = suggest(wardrobe, day(10, 15, { rain: 90, code: 63 }))
    expect(look.garmentIds).toContain('Regenjacke')
    expect(look.garmentIds).toContain('Schwarze Stiefel')
  })
  it('bei Hitze: kurze Hose, kein Pullover, keine Jacke, keine Wollmütze', () => {
    const { garmentIds } = suggest(wardrobe, day(20, 32))
    expect(garmentIds).toContain('Kurze Hose')
    expect(garmentIds.some((id) => /pullover|jacke|mütze/i.test(id))).toBe(
      false,
    )
  })
  it('verlangt ohne Wetter und Saison keine Jacke, aber auch keine Sandalen', () => {
    const { garmentIds } = generateOutfits(
      wardrobe,
      DEFAULT_OUTFIT_OPTIONS,
      DEFAULT_PREFERENCES,
      [],
      0,
      undefined,
      new Map(),
      { pieces: new Map(), combinations: new Map(), day: '2026-12-22' },
    )[0]
    expect(garmentIds.some((id) => /jacke/i.test(id))).toBe(false)
    expect(garmentIds).not.toContain('Sandalen')
    expect(garmentIds).not.toContain('Kurze Hose')
  })
  it('nimmt die erfasste Wärme vor dem Namen', () => {
    const items = [
      ...wardrobe.filter((item) => item.category !== 'Jacken'),
      piece('Winterjacke dünn', 'Jacken', 'Schwarz', { warmth: 1 }),
      piece('Blaue Jacke', 'Jacken', 'Blau', { warmth: 3 }),
    ]
    expect(suggest(items, day(-4, 1)).garmentIds).toContain('Blaue Jacke')
  })
  it('zieht das einzige Paar an, auch wenn es nicht ideal ist', () => {
    const items = wardrobe.filter(
      (item) => item.category !== 'Schuhe' || item.id === 'Sandalen',
    )
    expect(suggest(items, day(2, 6, { rain: 90 })).garmentIds).toContain(
      'Sandalen',
    )
  })
})

describe('Farben, Muster, Schuhe', () => {
  it('bleibt bei höchstens drei Farbfamilien und einem Akzent', () => {
    const items = [
      piece('Rotes Shirt', 'Oberteile', 'Rot'),
      piece('Weisses Shirt', 'Oberteile', 'Weiss'),
      piece('Grüne Hose', 'Hosen', 'Grün'),
      piece('Schwarze Hose', 'Hosen'),
      piece('Gelbe Sneaker', 'Schuhe', 'Gelb'),
      piece('Weisse Sneaker', 'Schuhe', 'Weiss'),
    ]
    const strong = suggest(items).garmentIds.filter((id) =>
      /Rot|Grün|Gelb/.test(id),
    )
    expect(strong.length).toBeLessThanOrEqual(1)
  })
  it('kombiniert nicht zwei gemusterte Stücke', () => {
    const pattern = { secondaryColors: ['Weiss'] }
    const items = [
      piece('Kariertes Hemd', 'Oberteile', 'Blau', pattern),
      piece('Karierte Hose', 'Hosen', 'Blau', pattern),
      piece('Graue Hose', 'Hosen', 'Grau'),
      piece('Weisse Sneaker', 'Schuhe', 'Weiss'),
    ]
    expect(suggest(items).garmentIds).toContain('Graue Hose')
  })
  it('gibt der Stoffhose Lederschuhe und der Jogginghose Laufschuhe', () => {
    const shoes = [
      piece('Laufschuhe', 'Schuhe'),
      piece('Schwarze Lederschuhe', 'Schuhe'),
    ]
    const shirt = piece('Graues Shirt', 'Oberteile', 'Grau')
    expect(
      suggest([shirt, piece('Stoffhose', 'Hosen'), ...shoes]).garmentIds,
    ).toContain('Schwarze Lederschuhe')
    expect(
      suggest([shirt, piece('Jogginghose', 'Hosen'), ...shoes]).garmentIds,
    ).toContain('Laufschuhe')
  })
  it('lässt den Hoodie im Büro weg, solange ein feiner Pullover da ist', () => {
    const items = [
      ...wardrobe.filter((item) => item.id !== 'Grauer Wollpullover'),
      piece('Grauer Hoodie', 'Oberteile', 'Grau'),
    ]
    expect(
      suggest(items, day(-3, 2), { occasion: 'Büro' }).garmentIds,
    ).not.toContain('Grauer Hoodie')
  })
})

describe('Lernen aus Tauschen und Bewertungen', () => {
  const date = '2026-09-10'
  const swaps = ['2026-09-01', '2026-09-04', '2026-09-08'].map((at) => ({
    day: at,
    out: 'Rotes Hemd',
    in: 'Blaues Hemd',
  }))
  it('schlägt ein mehrmals weggetauschtes Stück seltener vor', () => {
    const items = [
      piece('Rotes Hemd', 'Oberteile', 'Blau'),
      piece('Blaues Hemd', 'Oberteile', 'Blau'),
      piece('Jeans', 'Hosen'),
      piece('Sneaker', 'Schuhe', 'Weiss'),
    ]
    const count = (preferences: Preferences) =>
      Array.from({ length: 10 }, (_, seed) =>
        generateOutfits(
          items,
          DEFAULT_OUTFIT_OPTIONS,
          preferences,
          [],
          seed,
          day(18, 24, { day: date }),
        )[0].garmentIds.includes('Rotes Hemd'),
      ).filter(Boolean).length
    expect(count({ ...DEFAULT_PREFERENCES, swaps })).toBe(0)
    expect(count(DEFAULT_PREFERENCES)).toBeGreaterThan(0)
  })
  it('zählt einen einzelnen Tausch kaum und alte gar nicht', () => {
    expect(swapScores(swaps.slice(0, 1), date).get('Rotes Hemd')).toBe(-0.3)
    expect(swapScores(swaps, date).get('Rotes Hemd')).toBe(-1.8)
    expect(swapScores(swaps, '2027-09-10').size).toBe(0)
  })
  it('nimmt einen sofort zurückgetauschten Tausch wieder heraus', () => {
    const once = recordSwap(undefined, { day: date, out: 'a', in: 'b' })
    expect(once).toHaveLength(1)
    expect(recordSwap(once, { day: date, out: 'b', in: 'a' })).toEqual([])
  })
  it('bietet beim Tauschen keinen Look an, der für den Anlass abgelehnt ist', () => {
    const ids = ['Weisses Hemd', 'Blaue Jeans', 'Weisse Sneaker']
    const bad = ['Blaues Hemd', 'Blaue Jeans', 'Weisse Sneaker']
    const feedback: OutfitFeedback[] = [
      {
        id: feedbackKey(bad, 'Alltag'),
        garmentIds: bad,
        occasion: 'Alltag',
        verdict: 'rejected',
        updatedAt: stamp,
      },
    ]
    const names = replacementChoices(
      wardrobe,
      ids,
      'Weisses Hemd',
      DEFAULT_OUTFIT_OPTIONS,
      DEFAULT_PREFERENCES,
      feedback,
    ).map((item) => item.id)
    expect(names).not.toContain('Blaues Hemd')
    expect(names).toContain('Graues T-Shirt')
  })
  it('zeigt beim Tauschen zuerst, was zum Wetter passt', () => {
    const choices = replacementChoices(
      wardrobe,
      ['Weisses Hemd', 'Blaue Jeans', 'Weisse Sneaker'],
      'Weisse Sneaker',
      DEFAULT_OUTFIT_OPTIONS,
      DEFAULT_PREFERENCES,
      [],
      day(-3, 1, { rain: 90, code: 73 }),
    )
    expect(choices[0].id).toBe('Schwarze Stiefel')
  })
})

describe('Getauschte Stücke speichern, sichern, abgleichen', () => {
  const today = localDay()
  // Backups only accept plain ids.
  const stored = wardrobe.map((item) => ({
    ...item,
    id: item.id.replaceAll(' ', '-').replaceAll('ü', 'ue'),
  }))
  const ids = ['Weisses-Hemd', 'Blaue-Jeans', 'Weisse-Sneaker']
  const note = { day: today, out: 'Weisses-Hemd', in: 'Blaues-Hemd' }
  async function swapped() {
    const db = new WardrobeDatabase(`swaps-${crypto.randomUUID()}`)
    await db.garments.bulkPut(stored)
    await swapDailyPiece(
      {
        day: today,
        ids,
        targetId: note.out,
        replacementId: note.in,
        options: DEFAULT_OUTFIT_OPTIONS,
        expectedEntry: null,
        expectedSelection: null,
      },
      db,
    )
    return db
  }
  const saved = async (db: WardrobeDatabase) =>
    (await db.preferences.get('personal'))?.swaps

  it('merkt sich den Tausch und nimmt ihn in die Sicherung auf', async () => {
    const db = await swapped()
    expect(await saved(db)).toEqual([note])
    const data = parseFullBackup(await createDatabaseBackup(db))
    expect(data.preferences?.swaps).toEqual([note])
    const other = new WardrobeDatabase(`swaps-${crypto.randomUUID()}`)
    await importFullBackup(data, 'replace', other)
    expect(await saved(other)).toEqual([note])
  })
  it('vereint die Tausche beider Geräte und kommt dann zur Ruhe', async () => {
    const db = await swapped()
    const data = parseFullBackup(await createDatabaseBackup(db))
    const older = { day: '2026-01-02', out: 'Beige-Chino', in: 'Blaue-Jeans' }
    const incoming = {
      ...data,
      preferences: {
        ...data.preferences!,
        swaps: [older],
        updatedAt: '2099-01-01T00:00:00.000Z',
      },
    }
    await importFullBackup(incoming, 'merge', db)
    expect(await saved(db)).toEqual([older, note])
    const merged = await db.preferences.get('personal')
    // Newer than the other device's copy, so that the union is uploaded.
    expect(merged!.updatedAt > incoming.preferences.updatedAt).toBe(true)
    await importFullBackup(incoming, 'merge', db)
    expect(await db.preferences.get('personal')).toEqual(merged)
    expect(mergeSwaps([note], [note])).toEqual([note])
  })
  it('vergisst Tausche eines gelöschten Stücks', async () => {
    const db = await swapped()
    await deleteGarment(note.out, db)
    expect(await saved(db)).toEqual([])
  })
  it('liest alte Sicherungen ohne das Feld und lehnt kaputte Werte ab', async () => {
    const db = await swapped()
    const raw = JSON.parse(await createDatabaseBackup(db))
    const read = (swaps: unknown) =>
      parseFullBackup(
        JSON.stringify({ ...raw, preferences: { ...raw.preferences, swaps } }),
      )
    expect(read(undefined).preferences).not.toHaveProperty('swaps')
    expect(() => read('viel')).toThrow()
    expect(() => read([{ ...note, day: 'gestern' }])).toThrow()
    expect(() => read(Array(MAX_SWAPS + 1).fill(note))).toThrow()
    expect(parseSwaps([{ ...note, in: note.out }])).toBeUndefined()
  })
})

describe('Begründung und Tempo', () => {
  it('nennt höchstens vier kurze Gründe und das Wetter', () => {
    const look = suggest(wardrobe, day(-5, -1, { rain: 90, code: 73 }))
    expect(look.reasons.length).toBeGreaterThan(0)
    expect(look.reasons.length).toBeLessThanOrEqual(4)
    expect(look.reasons.join(' ')).toMatch(/Schnee|Regen|kalt|warm|°/i)
    expect(look.reasons.join(' ')).not.toMatch(/ß|–|—/)
  })
  it('bleibt bei 100 Stücken schnell', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({
      ...wardrobe[i % wardrobe.length],
      id: `p${i}`,
    }))
    suggest(items, day(5, 12))
    const times = Array.from({ length: 5 }, () => {
      const start = performance.now()
      suggest(items, day(5, 12))
      return performance.now() - start
    }).sort((a, b) => a - b)
    // Usually about 15 ms; generous because test machines are shared.
    expect(times[0]).toBeLessThan(150)
  })
})
