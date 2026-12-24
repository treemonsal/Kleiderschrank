/** What a person earns; only used on this device to turn prices into time. */
export interface Wage {
  /** Take-home pay in CHF per month. */
  monthly: number
  /** Working hours per week. */
  weekly: number
}
export const DEFAULT_WEEKLY_HOURS = 42

/** „1'299.50“, „89,90“ or „89.–“ as a number; nothing unless it is one. */
export function parseAmount(text: string, max: number): number | undefined {
  const value = Number(
    text
      .replace(/[\s'’]|CHF|Fr\.?/gi, '')
      .replace(/[.,][–—-]+$/, '')
      .replace(',', '.'),
  )
  return value > 0 && value <= max ? Math.round(value * 100) / 100 : undefined
}

export const isWage = (value: unknown): value is Wage => {
  const { monthly, weekly } = (value ?? {}) as Partial<Wage>
  return (
    typeof monthly === 'number' &&
    monthly > 0 &&
    monthly <= 100_000 &&
    typeof weekly === 'number' &&
    weekly > 0 &&
    weekly <= 80
  )
}

/** „17 Stunden Arbeit“, from a day and a half on with the days as well. */
export function describeWork(price: number, wage: Wage): string {
  const hours = (price * wage.weekly * 52) / (wage.monthly * 12)
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} Minuten Arbeit`
  const shown = hours < 10 ? Math.round(hours * 2) / 2 : Math.round(hours)
  const days = Math.round(hours / (wage.weekly / 5))
  return (
    `${shown} ${shown === 1 ? 'Stunde' : 'Stunden'} Arbeit` +
    (hours >= (wage.weekly / 5) * 1.5 ? `, ${days} Arbeitstage` : '')
  )
}
