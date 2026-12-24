import type { Garment, Season, Style } from './model'
import { topLayer } from './layers'
import { accessoriesFit } from './accessories'
import type { StyleInterview } from './style-interview'
import type { ShoppingPreferences } from './shopping-model'
import type { SwapNote } from './swap-history'
import type { Wage } from './work-hours'

export const OCCASIONS = ['Alltag', 'Büro', 'Abend', 'Freizeit'] as const
export type Occasion = (typeof OCCASIONS)[number]
export interface OutfitOptions {
  occasion: Occasion
  season: Season | 'Alle'
  style: Style | 'Alle'
  includeAccessory: boolean
}
export const DEFAULT_OUTFIT_OPTIONS: OutfitOptions = {
  occasion: 'Alltag',
  season: 'Alle',
  style: 'Alle',
  includeAccessory: false,
}
export interface SavedOutfit {
  id: string
  name: string
  garmentIds: string[]
  occasion: Occasion
  season: Season | 'Alle'
  style: Style | 'Alle'
  favorite: boolean
  createdAt: string
  updatedAt: string
}
export interface OutfitFeedback {
  id: string
  garmentIds: string[]
  verdict: 'liked' | 'rejected'
  updatedAt: string
  reason?: 'combination' | 'colors' | 'style' | 'occasion' | 'bold'
  occasion?: Occasion
}
export interface StyleProfile {
  version: 1
  status: 'completed' | 'skipped'
  colorMood: 'neutral' | 'balanced' | 'colorful'
  variety: 'familiar' | 'balanced' | 'explore'
  usualOccasion: Occasion
  avoidColors: string[]
}
export interface DailySelection {
  day: string
  garmentIds: string[]
  options: OutfitOptions
  updatedAt: string
}
export interface BackupReminderState {
  updatedAt?: string
  firstSeenAt: string
  lastExportedAt?: string
  lastExportedRevision?: string
  snoozedUntil?: string
  disabled?: boolean
}
export interface Preferences {
  id: 'personal'
  styles: Style[]
  colors: string[]
  updatedAt: string
  outfitOptions?: OutfitOptions
  useWeather?: boolean
  dailySelection?: DailySelection
  backupReminder?: BackupReminderState
  styleProfile?: StyleProfile
  styleInterview?: StyleInterview
  shopping?: ShoppingPreferences
  /** Move pieces to the laundry automatically after typical wear counts (default on). */
  autoLaundry?: boolean
  /** Personal temperature feeling; shifts layering thresholds. */
  comfort?: Comfort
  /** Turns prices into working hours; never leaves for any AI. */
  wage?: Wage
  /** Pieces exchanged in daily outfits, a gentle hint for later ones. */
  swaps?: SwapNote[]
  /** Name shown on the profile; without it the Google account or „Profil“. */
  displayName?: string
  /** Own profile picture, a small square JPEG as data URL (see avatar.ts). */
  avatar?: string
}
export const COMFORTS = ['cold', 'normal', 'warm'] as const
export type Comfort = (typeof COMFORTS)[number]
export const DEFAULT_PREFERENCES: Preferences = {
  id: 'personal',
  styles: [],
  colors: [],
  updatedAt: '1970-01-01T00:00:00.000Z',
}
export interface OutfitCandidate {
  key: string
  garmentIds: string[]
  reasons: string[]
  score: number
}
export function outfitKey(ids: string[]): string {
  return JSON.stringify([...ids].sort())
}
/**
 * A rating belongs to a combination and, when given, the occasion it was
 * rated for: the same look may suit Alltag but not Büro.
 */
export function feedbackKey(ids: string[], occasion?: Occasion): string {
  return occasion ? `${outfitKey(ids)}@${occasion}` : outfitKey(ids)
}
export function isCompleteOutfit(items: Garment[]): boolean {
  const count = (category: string) =>
    items.filter((item) => item.category === category).length
  const tops = items.filter((item) => item.category === 'Oberteile')
  // One top, or a shirt with a pullover over it (layers.ts).
  const topsFit =
    tops.length === 1 ||
    (tops.length === 2 &&
      tops.some((item) => topLayer(item) === 'base') &&
      tops.some((item) => topLayer(item) === 'mid'))
  return (
    items.length >= 2 &&
    items.length <= 8 &&
    new Set(items.map((item) => item.id)).size === items.length &&
    count('Schuhe') === 1 &&
    count('Jacken') <= 1 &&
    accessoriesFit(items.filter((item) => item.category === 'Accessoires')) &&
    ((count('Kleider') === 1 && tops.length === 0 && count('Hosen') === 0) ||
      (count('Kleider') === 0 && topsFit && count('Hosen') === 1))
  )
}
