import type { Garment, Style } from './model'

// Classic styling rules for the recorded color names. They are transparent
// heuristics for named colors only; real shades, patterns and fabrics are unknown.
export const NEUTRALS = new Set(['Schwarz', 'Weiss', 'Grau', 'Beige', 'Braun'])

const pair = (a: string, b: string) => [a, b].sort().join('+')
const ACCENT_PAIRS: Record<string, Rule> = {
  [pair('Blau', 'Rosa')]: [1, 'Blau und Rosa ergeben einen weichen Kontrast.'],
  [pair('Blau', 'Gelb')]: [
    0.75,
    'Blau und Gelb sind ein klassischer Gegensatz.',
  ],
  [pair('Blau', 'Rot')]: [0.5, 'Blau und Rot wirken klassisch, fast maritim.'],
  [pair('Blau', 'Grün')]: [
    0.5,
    'Blau und Grün liegen im Farbkreis nebeneinander.',
  ],
  [pair('Blau', 'Violett')]: [
    0.5,
    'Blau und Violett bilden einen ruhigen Verlauf.',
  ],
  [pair('Grün', 'Rosa')]: [0.5, 'Grün und Rosa ergänzen sich frisch.'],
  [pair('Rosa', 'Violett')]: [
    0.25,
    'Rosa und Violett bleiben in einer Farbfamilie.',
  ],
  [pair('Grün', 'Gelb')]: [0, ''],
  [pair('Rosa', 'Gelb')]: [0, ''],
  [pair('Rot', 'Gelb')]: [-0.5, 'Rot und Gelb zusammen wirken sehr laut.'],
  [pair('Gelb', 'Violett')]: [
    -0.75,
    'Gelb und Violett zusammen wirken sehr laut.',
  ],
  [pair('Rot', 'Rosa')]: [-1, 'Rot und Rosa beissen sich oft.'],
  [pair('Rot', 'Violett')]: [-1, 'Rot und Violett beissen sich oft.'],
  [pair('Grün', 'Violett')]: [-1, 'Grün und Violett beissen sich oft.'],
  [pair('Rot', 'Grün')]: [
    -1.5,
    'Rot und Grün zusammen wirken schnell weihnachtlich.',
  ],
}
const NEUTRAL_PAIRS: Record<string, Rule> = {
  [pair('Schwarz', 'Weiss')]: [
    0.5,
    'Schwarz und Weiss bilden einen klaren Kontrast.',
  ],
  [pair('Beige', 'Weiss')]: [0.25, ''],
  [pair('Braun', 'Beige')]: [0.25, ''],
  [pair('Schwarz', 'Braun')]: [
    -0.5,
    'Schwarz und Braun sind ein umstrittener Mix.',
  ],
}

// Rough dress code per recorded style: elegant pieces sit high, sporty low.
export const FORMALITY: Record<Style, number> = {
  Elegant: 2,
  Minimalistisch: 1,
  Vintage: 0.5,
  Casual: 0,
  Streetwear: -1,
  Sportlich: -2,
}

/** Jeans and other blue trousers count as a neutral base in everyday styling. */
export function effectiveColor(item: Pick<Garment, 'category' | 'color'>) {
  return item.category === 'Hosen' && item.color === 'Blau'
    ? 'Denim'
    : item.color
}
/** For colours out of effectiveColor. */
export const isNeutral = (color: string) =>
  NEUTRALS.has(color) || color === 'Denim'

export interface Harmony {
  score: number
  note?: string
  /** Colours that clearly fight each other; a taste question never does. */
  clash?: string
}

/** Black, white and grey count as one family, so do the earthy tones. */
const FAMILY: Record<string, string> = {
  Schwarz: 'Unbunt',
  Weiss: 'Unbunt',
  Grau: 'Unbunt',
  Beige: 'Erdig',
  Braun: 'Erdig',
  Denim: 'Blau',
  Rosa: 'Rot',
}
export const MAX_COLOR_FAMILIES = 3

/**
 * A calm look: at most three colour families, a neutral base and one accent.
 * Blue trousers count as denim, so jeans with a red shirt is one accent.
 */
export function colorBalance(items: Pick<Garment, 'category' | 'color'>[]): {
  score: number
  families: number
  accents: string[]
} {
  const known = items.filter((item) => item.color)
  const colors = [...new Set(known.map(effectiveColor))]
  const accents = colors.filter((color) => !isNeutral(color))
  const families = new Set(colors.map((color) => FAMILY[color] ?? color)).size
  let score =
    accents.length <= 1 ? 3 : accents.length === 2 ? 0.5 : 1 - accents.length
  score -= 2 * Math.max(0, families - MAX_COLOR_FAMILIES)
  // Five or more different tones look restless even when each one is quiet.
  score -= 0.5 * Math.max(0, colors.length - 4)
  // Colour on top and below leaves nothing calm to hold on to.
  const loud = (category: string) =>
    known.some(
      (item) => item.category === category && !isNeutral(effectiveColor(item)),
    )
  if (loud('Hosen') && loud('Oberteile')) score -= 0.8
  return {
    score: items.length ? (score * known.length) / items.length : 0,
    families,
    accents,
  }
}

type Rule = [score: number, note: string]
const rulesFor = (colors: string[], table: Record<string, Rule>) =>
  colors.flatMap((a, index) =>
    colors.slice(index + 1).flatMap((b) => {
      const rule = table[pair(a, b)]
      return rule ? [rule] : []
    }),
  )
/** From here on a pair is a clash and not just lively. */
const CLASH = -1

export function colorHarmony(
  items: Pick<Garment, 'category' | 'color'>[],
): Harmony {
  const colors = items.map(effectiveColor).filter(Boolean)
  if (colors.length < 2) return { score: 0 }
  const unique = [...new Set(colors)]
  const accents = unique.filter((color) => !isNeutral(color))
  const rules: Rule[] = [
    ...rulesFor(accents, ACCENT_PAIRS),
    ...rulesFor(
      unique.filter((color) => NEUTRALS.has(color)),
      NEUTRAL_PAIRS,
    ),
  ]
  if (accents.includes('Bunt') && accents.length > 1)
    rules.unshift([-1.5, 'Ein buntes Stück verträgt kaum weitere Farbakzente.'])
  if (unique.length === 1 && colors.length >= 3)
    rules.push([0.5, 'Ton in Ton wirkt ruhig und durchdacht.'])
  else if (accents.length === 1 && unique.length >= 2) rules.push([0.5, ''])
  // The strongest rule speaks for the look; the first one wins a tie.
  const strongest = (list: Rule[]) =>
    list.reduce<Rule | undefined>(
      (best, rule) =>
        rule[1] && (!best || Math.abs(rule[0]) > Math.abs(best[0]))
          ? rule
          : best,
      undefined,
    )?.[1]
  return {
    score: rules.reduce((sum, [score]) => sum + score, 0),
    note: strongest(rules),
    clash: strongest(rules.filter(([score]) => score <= CLASH)),
  }
}

export function styleCoherence(items: Pick<Garment, 'styles'>[]): Harmony {
  const levels = items
    .filter((item) => item.styles.length)
    .map(
      (item) =>
        item.styles.reduce((sum, style) => sum + FORMALITY[style], 0) /
        item.styles.length,
    )
  if (levels.length < 2) return { score: 0 }
  const spread = Math.max(...levels) - Math.min(...levels)
  if (spread >= 3.5)
    return {
      score: -1.5,
      note: 'Sehr sportliche und sehr elegante Stücke treffen aufeinander.',
    }
  if (spread <= 1) return { score: 0.5 }
  return { score: 0 }
}
