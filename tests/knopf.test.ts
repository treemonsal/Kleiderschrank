import { describe, expect, it } from 'vitest'
import { gearFor, gearLabel } from '../src/knopf'
import type { WeatherDay } from '../src/weather'

const day = (
  min: number,
  max: number,
  rain: number,
  code: number,
): WeatherDay => ({ day: '2026-12-23', min, max, rain, code })

describe('Knopf wears what the forecast asks for', () => {
  it('wears nothing without a forecast or on a mild day', () => {
    expect(gearFor(undefined)).toEqual([])
    expect(gearFor(day(9, 16, 20, 3))).toEqual([])
  })
  it('dresses for the cold in steps', () => {
    expect(gearFor(day(5, 12, 10, 3))).toEqual(['Schal'])
    expect(gearFor(day(0, 6, 10, 3))).toEqual(['Mütze', 'Schal'])
    expect(gearFor(day(-5, 1, 10, 0))).toEqual(['Mütze', 'Schal', 'Handschuhe'])
  })
  it('takes the umbrella for rain, not for snow or a slight chance', () => {
    expect(gearFor(day(12, 18, 50, 61))).toEqual(['Schirm'])
    expect(gearFor(day(12, 18, 49, 61))).toEqual([])
    expect(gearFor(day(1, 5, 90, 73))).toEqual(['Mütze', 'Schal', 'Handschuhe'])
  })
  it('needs a clear sky for the glasses and heat for the hat', () => {
    expect(gearFor(day(13, 22, 5, 0))).toEqual(['Sonnenbrille'])
    expect(gearFor(day(18, 31, 5, 1))).toEqual(['Sonnenhut', 'Sonnenbrille'])
    expect(gearFor(day(18, 31, 5, 3))).toEqual([])
    expect(gearFor(day(18, 31, 70, 1))).toEqual(['Schirm'])
  })
  it('reads like a sentence', () => {
    expect(gearLabel([])).toBe('')
    expect(gearLabel(['Schal'])).toBe('Schal')
    expect(gearLabel(['Mütze', 'Schal', 'Schirm'])).toBe(
      'Mütze, Schal und Schirm',
    )
  })
})
