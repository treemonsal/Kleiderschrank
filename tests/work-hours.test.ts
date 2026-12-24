import { describe, expect, it } from 'vitest'
import { describeWork, isWage, parseAmount } from '../src/work-hours'

describe('Preis in Arbeitsstunden', () => {
  it('liest Beträge, wie sie auf Schildern stehen', () => {
    for (const [text, value] of [
      ['89.90', 89.9],
      ['89,90', 89.9],
      ['89.–', 89],
      ['89.-', 89],
      ["1'299.50", 1299.5],
      ['1’299', 1299],
      ['CHF 49.95', 49.95],
      ['Fr. 20', 20],
    ] as const)
      expect(parseAmount(text, 100_000), text).toBe(value)
  })

  it('erfindet nichts aus Unlesbarem', () => {
    for (const text of ['', '0', '-5', 'null', 'gratis', '12.34.56', '1e9'])
      expect(parseAmount(text, 100_000), text).toBeUndefined()
  })

  it('rechnet den Preis in Arbeitszeit um', () => {
    const wage = { monthly: 980, weekly: 42 }
    // 42 hours x 52 weeks / 12 months = 182 hours a month.
    expect(describeWork(980, wage)).toBe('182 Stunden Arbeit, 22 Arbeitstage')
    expect(describeWork(89.9, wage)).toBe('17 Stunden Arbeit, 2 Arbeitstage')
    expect(describeWork(24.95, wage)).toBe('4.5 Stunden Arbeit')
    expect(describeWork(5.4, wage)).toBe('1 Stunde Arbeit')
    expect(describeWork(2, wage)).toBe('22 Minuten Arbeit')
  })

  it('nimmt nur sinnvolle Löhne an', () => {
    expect(isWage({ monthly: 980, weekly: 42 })).toBe(true)
    for (const value of [
      null,
      {},
      { monthly: 0, weekly: 42 },
      { monthly: 980, weekly: 81 },
      { monthly: '980', weekly: 42 },
      { monthly: NaN, weekly: 42 },
    ])
      expect(isWage(value)).toBe(false)
  })
})
