import { describe, expect, it } from 'vitest'
import type { Garment } from '../src/model'
import { DEFAULT_PREFERENCES } from '../src/outfit-model'
import { isSimilar, judge } from '../src/verdict'

const piece = (
  id: string,
  category: Garment['category'],
  color = 'Weiss',
  extra: Partial<Garment> = {},
): Garment => ({
  id,
  name: id,
  category,
  color,
  brand: '',
  seasons: [],
  styles: ['Casual'],
  notes: '',
  favorite: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...extra,
})
const wardrobe = [
  piece('Shirt weiss', 'Oberteile'),
  piece('Shirt schwarz', 'Oberteile', 'Schwarz'),
  piece('Shirt blau', 'Oberteile', 'Blau'),
  piece('Jeans', 'Hosen', 'Blau'),
  piece('Chino', 'Hosen', 'Beige'),
  piece('Hose schwarz', 'Hosen', 'Schwarz'),
  piece('Sneaker', 'Schuhe'),
]
const hoodie = piece('Hoodie', 'Oberteile', 'Grau', { layer: 'mid' })
const ask = (
  item: Garment,
  items = wardrobe,
  preferences = DEFAULT_PREFERENCES,
  idle?: Set<string>,
) => judge(item, items, preferences, [], idle)

describe('Im Laden prüfen', () => {
  it('sagt Ja mit drei verschiedenen Outfits aus echten Stücken', () => {
    const verdict = ask(hoodie)
    expect(verdict.answer).toBe('yes')
    expect(verdict.reason).toBe('Passt zu 3 von 3 Hosen.')
    expect(verdict.looks).toHaveLength(3)
    const keys = verdict.looks.map((look) =>
      look
        .map((item) => item.id)
        .sort()
        .join(),
    )
    expect(new Set(keys).size).toBe(3)
    for (const look of verdict.looks) {
      expect(look).toContain(hoodie)
      for (const item of look)
        if (item !== hoodie) expect(wardrobe).toContain(item)
      expect(look.map((item) => item.category).sort()).toEqual([
        'Hosen',
        'Oberteile',
        'Schuhe',
      ])
    }
  })

  it('beurteilt jede Art, auch Jacken, Schuhe und Accessoires', () => {
    for (const category of ['Jacken', 'Accessoires', 'Hosen'] as const) {
      const item = piece('neu', category, 'Grau')
      const verdict = ask(item)
      expect(verdict.answer, category).toBe('yes')
      for (const look of verdict.looks) expect(look).toContain(item)
    }
    expect(ask(piece('neu', 'Schuhe', 'Schwarz')).answer).toBe('yes')
  })

  it('sagt Nein, wenn genug ähnliche Stücke da sind', () => {
    const shirts = [1, 2, 3].map((number) =>
      piece(`Shirt ${number}`, 'Oberteile', 'Schwarz'),
    )
    const items = [...wardrobe.slice(3), ...shirts]
    const verdict = ask(piece('neu', 'Oberteile', 'Schwarz'), items)
    expect(verdict).toMatchObject({
      answer: 'no',
      reason: 'Du hast schon 3 ähnliche Stücke.',
      looks: [],
    })
    expect(verdict.similar.map((item) => item.id)).toEqual(
      shirts.map((item) => item.id),
    )
    expect(
      ask(piece('neu', 'Oberteile', 'Schwarz'), items.slice(0, -1)).answer,
    ).toBe('yes')
  })

  it('verlangt ein ähnliches Stück mehr, solange nur Art und Farbe bekannt sind', () => {
    const bare = piece('neu', 'Jacken', 'Schwarz', { styles: [] })
    const one = [...wardrobe, piece('Jacke', 'Jacken', 'Schwarz')]
    expect(ask(bare, one).answer).toBe('yes')
    expect(ask({ ...bare, warmth: 3 }, one).answer).toBe('no')
  })

  it('sagt Nein, wenn das ähnliche Stück ungetragen im Schrank hängt', () => {
    const chino = piece('neu', 'Hosen', 'Beige')
    expect(ask(chino).answer).toBe('yes')
    expect(
      ask(chino, wardrobe, DEFAULT_PREFERENCES, new Set(['Chino'])),
    ).toMatchObject({
      answer: 'no',
      reason:
        'Du hast ein ähnliches Stück und trägst es seit zwei Monaten nicht.',
    })
  })

  it('zählt Wäsche als vorhanden, Aussortiertes nicht', () => {
    const laundry = wardrobe.map((item) => ({ ...item, inLaundry: true }))
    expect(ask(hoodie, laundry).answer).toBe('yes')
    const gone = wardrobe.map((item) => ({
      ...item,
      archivedAt: '2026-10-01T00:00:00.000Z',
    }))
    expect(ask(hoodie, gone).answer).toBe('open')
  })

  it('urteilt bei zu kleinem Kleiderschrank nicht und nennt, was fehlt', () => {
    expect(ask(hoodie, wardrobe.slice(0, 3))).toMatchObject({
      answer: 'open',
      reason:
        'Für drei Outfits fehlen noch Hosen oder Schuhe im Kleiderschrank.',
    })
    const one = ask(hoodie, [wardrobe[3], wardrobe[6]])
    expect(one.answer).toBe('open')
    expect(one.looks).toHaveLength(1)
    const colorless = wardrobe.map((item) =>
      item.category === 'Hosen' ? { ...item, color: '' } : item,
    )
    expect(ask(hoodie, colorless).reason).toBe(
      'Für drei Outfits fehlen noch Hosen im Kleiderschrank. Bei 3 Stücken fehlt die Farbe.',
    )
  })

  it('sagt Nein mit Grund, wenn sich alles beisst', () => {
    const loud = [
      piece('Hose grün', 'Hosen', 'Grün'),
      piece('Hose rosa', 'Hosen', 'Rosa'),
      piece('Hose violett', 'Hosen', 'Violett'),
      piece('Sneaker', 'Schuhe'),
    ]
    const verdict = ask(piece('neu', 'Oberteile', 'Rot'), loud)
    expect(verdict).toMatchObject({
      answer: 'no',
      reason:
        'Passt zu nichts in deinem Kleiderschrank. Rot und Grün zusammen wirken schnell weihnachtlich.',
    })
  })

  it('achtet auf gemiedene Farben', () => {
    const preferences = {
      ...DEFAULT_PREFERENCES,
      styleProfile: { avoidColors: ['Grau'] },
    } as unknown as typeof DEFAULT_PREFERENCES
    expect(ask(hoodie, wardrobe, preferences)).toMatchObject({
      answer: 'no',
      reason: 'Grau willst du laut Stilprofil seltener tragen.',
    })
  })

  it('verwechselt Shorts, Boots und Lagen nicht mit ähnlichen Stücken', () => {
    const jeans = piece('Jeans', 'Hosen', 'Blau')
    expect(isSimilar(jeans, piece('Hose', 'Hosen', 'Blau'))).toBe(true)
    expect(isSimilar(jeans, piece('Jeansshorts', 'Hosen', 'Blau'))).toBe(false)
    expect(
      isSimilar(piece('Shirt', 'Oberteile', 'Grau', { layer: 'base' }), hoodie),
    ).toBe(false)
    expect(
      isSimilar(piece('Sneaker', 'Schuhe'), piece('Boots', 'Schuhe')),
    ).toBe(false)
    expect(isSimilar(piece('a', 'Hosen', ''), piece('b', 'Hosen', ''))).toBe(
      false,
    )
  })

  it('bleibt auch mit einem vollen Kleiderschrank schnell', () => {
    const colors = ['Weiss', 'Schwarz', 'Blau', 'Grau', 'Beige', 'Grün']
    const full = (['Oberteile', 'Hosen', 'Schuhe'] as const).flatMap(
      (category, slot) =>
        Array.from({ length: [40, 20, 10][slot] }, (_, index) =>
          piece(
            `${category} ${index}`,
            category,
            colors[index % colors.length],
          ),
        ),
    )
    const started = performance.now()
    expect(ask(piece('neu', 'Jacken', 'Schwarz'), full).answer).toBe('yes')
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
