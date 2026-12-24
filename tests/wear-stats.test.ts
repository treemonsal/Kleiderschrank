import { describe, expect, it } from 'vitest'
import { describeWear, idlePieces, wearStats } from '../src/wear-stats'
import type { CalendarEntry } from '../src/calendar'
import type { Garment } from '../src/model'
import type { SavedOutfit } from '../src/outfit-model'

const outfit = (id: string, garmentIds: string[]) =>
  ({ id, garmentIds }) as SavedOutfit
const entry = (day: string, outfitId: string, status = 'worn') =>
  ({ id: day, day, outfitId, status }) as CalendarEntry

describe('Tragestatistik', () => {
  it('zählt nur bestätigte vergangene Tage und merkt den letzten', () => {
    const stats = wearStats(
      [
        entry('2026-10-01', 'a'),
        entry('2026-10-10', 'b'),
        entry('2026-10-20', 'a', 'planned'),
        entry('2026-10-30', 'a'),
      ],
      [outfit('a', ['hemd', 'hose']), outfit('b', ['hemd'])],
      '2026-10-24',
    )
    expect(stats.get('hemd')).toEqual({ count: 2, lastWorn: '2026-10-10' })
    expect(stats.get('hose')).toEqual({ count: 1, lastWorn: '2026-10-01' })
  })

  it('beschreibt Stücke verständlich', () => {
    expect(describeWear(undefined)).toBe('Noch nie getragen')
    expect(
      describeWear({ count: 3, lastWorn: '2026-10-20' }, '2026-10-24'),
    ).toBe('3× getragen · zuletzt vor 4 Tagen')
    expect(
      describeWear({ count: 1, lastWorn: '2026-10-23' }, '2026-10-24'),
    ).toBe('1× getragen · zuletzt gestern')
  })
})

describe('Ungetragene Stücke', () => {
  const garment = (id: string, extra: Partial<Garment> = {}) =>
    ({
      id,
      name: id,
      category: 'Oberteile',
      seasons: [],
      createdAt: '2026-01-01T10:00:00.000Z',
      ...extra,
    }) as unknown as Garment
  const days = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      entry(`2026-10-${String(index + 1).padStart(2, '0')}`, 'a'),
    )
  const outfits = [outfit('a', ['getragen'])]
  const items = [
    garment('getragen'),
    garment('vergessen'),
    garment('neu', { createdAt: '2026-10-15T10:00:00.000Z' }),
    garment('sommer', { seasons: ['Sommer'] }),
    garment('winterjacke', { category: 'Jacken', warmth: 3 }),
  ]

  it('nennt nur alte, zur Jahreszeit passende Stücke', () => {
    expect([...idlePieces(items, days(20), outfits, '2026-10-24')]).toEqual([
      'vergessen',
    ])
  })

  it('schweigt, solange zu wenige Tage festgehalten sind', () => {
    expect(idlePieces(items, days(19), outfits, '2026-10-24').size).toBe(0)
  })
})
