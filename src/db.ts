import { isWarmth } from './warmth'
import { isTopLayer } from './layers'
import Dexie, { type Table } from 'dexie'
import { parseStyleProfile } from './personalization'
import { cleanSecondaryColors, COLORS, STYLES } from './model'
import type { Garment, GarmentDraft } from './model'
import { lookTitle } from './swatch'
import type { SyncBase, SyncClock } from './sync-model'
import {
  createPhotoJob,
  isUnsorted,
  withoutStep,
  type PhotoJob,
  type PhotoPlan,
} from './photo-plan'
import type { CalendarEntry } from './calendar'
import type { WeatherState } from './weather'
import type { ChatSession } from './chat-model'
import {
  assertWardrobeCapacity,
  MAX_OUTFITS,
  UserFacingError,
} from './constraints'
import {
  DEFAULT_PREFERENCES,
  OCCASIONS,
  DEFAULT_OUTFIT_OPTIONS,
  feedbackKey,
  isCompleteOutfit,
  outfitKey,
  type OutfitFeedback,
  type OutfitOptions,
  type Preferences,
  type SavedOutfit,
  type StyleProfile,
} from './outfit-model'

export interface SyncState {
  /** Google account id („sub“). */
  id: string
  base: SyncBase
  lastSyncedAt: string
  /** This device's name in the clocks of the Drive copy. */
  device?: string
  /** Clock of the Drive copy that `base` describes. */
  clock?: SyncClock
}

export class WardrobeDatabase extends Dexie {
  garments!: Table<Garment, string>
  outfits!: Table<SavedOutfit, string>
  feedback!: Table<OutfitFeedback, string>
  preferences!: Table<Preferences, string>
  calendar!: Table<CalendarEntry, string>
  weather!: Table<WeatherState, string>
  chat!: Table<ChatSession, string>
  /** Device-local sync bookkeeping per Google account; never backed up. */
  syncState!: Table<SyncState, string>
  /** Open recognition and cut-outs of saved pieces; never backed up. */
  photoJobs!: Table<PhotoJob, string>
  constructor(name = 'mystyle-private-wardrobe') {
    super(name)
    this.version(1).stores({ garments: 'id, category, updatedAt' })
    this.version(2).stores({
      outfits: 'id, updatedAt, *garmentIds',
      feedback: 'id, updatedAt, *garmentIds',
      preferences: 'id',
    })
    this.version(3).stores({
      calendar: 'id, day, outfitId, status, updatedAt',
      weather: 'id',
    })
    this.version(4).stores({ garments: 'id, category, updatedAt' })
    this.version(5).stores({ chat: 'id, updatedAt' })
    this.version(6).stores({ syncState: 'id' })
    // Ratings are kept per occasion: re-key those that name one.
    this.version(7)
      .stores({ feedback: 'id, updatedAt, *garmentIds' })
      .upgrade(async (transaction) => {
        const table = transaction.table<OutfitFeedback, string>('feedback')
        for (const entry of await table.toArray()) {
          const id = feedbackKey(entry.garmentIds, entry.occasion)
          if (id === entry.id) continue
          await table.delete(entry.id)
          await table.put({ ...entry, id })
        }
      })
    this.version(8).stores({ photoJobs: 'id' })
  }
}
export async function deleteGarment(id: string, database = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.garments,
      database.outfits,
      database.feedback,
      database.calendar,
      database.preferences,
      database.chat,
      database.photoJobs,
    ],
    async () => {
      const ids = await database.outfits
        .where('garmentIds')
        .equals(id)
        .primaryKeys()
      if (ids.length)
        await database.calendar.where('outfitId').anyOf(ids).delete()
      await database.outfits.where('garmentIds').equals(id).delete()
      await database.feedback.where('garmentIds').equals(id).delete()
      await database.garments.delete(id)
      await database.photoJobs.delete(id)
      const chat = await database.chat.get('stylist')
      if (
        chat?.messages.some((message) => message.look?.garmentIds.includes(id))
      )
        await database.chat.put({
          ...chat,
          revision: crypto.randomUUID(),
          updatedAt: new Date(
            Math.max(Date.now(), Date.parse(chat.updatedAt) + 1),
          ).toISOString(),
          messages: chat.messages.map((message) =>
            message.look?.garmentIds.includes(id)
              ? { ...message, look: undefined }
              : message,
          ),
        })
      const preferences = await database.preferences.get('personal')
      const swapped = preferences?.swaps?.some(
        (note) => note.out === id || note.in === id,
      )
      const selected = preferences?.dailySelection?.garmentIds.includes(id)
      if (preferences && (selected || swapped))
        await database.preferences.put({
          ...preferences,
          ...(selected ? { dailySelection: undefined } : {}),
          ...(swapped
            ? {
                swaps: preferences.swaps!.filter(
                  (note) => note.out !== id && note.in !== id,
                ),
              }
            : {}),
          updatedAt: new Date(
            Math.max(Date.now(), Date.parse(preferences.updatedAt) + 1),
          ).toISOString(),
        })
    },
  )
}
export async function saveOutfit(
  ids: string[],
  options: OutfitOptions,
  database = db,
): Promise<string> {
  return database.transaction(
    'rw',
    database.garments,
    database.outfits,
    async () => {
      const garments = await database.garments.bulkGet(ids)
      if (
        ids.length < 2 ||
        ids.length > 8 ||
        new Set(ids).size !== ids.length ||
        garments.some((item) => !item)
      )
        throw new UserFacingError(
          'Ein Stück ist nicht mehr vorhanden. Bitte erstelle neue Vorschläge.',
        )
      if (!isCompleteOutfit(garments as Garment[]))
        throw new UserFacingError(
          'Die Kategorien haben sich geändert. Bitte erstelle neue Vorschläge.',
        )
      const same = (await database.outfits.toArray()).find(
        (item) => outfitKey(item.garmentIds) === outfitKey(ids),
      )
      if (same) return same.id
      if ((await database.outfits.count()) >= MAX_OUTFITS)
        throw new UserFacingError(
          'Du kannst bis zu 1000 Outfits speichern. Bitte entferne zuerst eines.',
        )
      const now = new Date().toISOString(),
        id = crypto.randomUUID()
      await database.outfits.put({
        id,
        name: lookTitle(garments as Garment[], `${options.occasion}-Outfit`),
        garmentIds: [...ids],
        occasion: options.occasion,
        season: options.season,
        style: options.style,
        favorite: false,
        createdAt: now,
        updatedAt: now,
      })
      return id
    },
  )
}
export async function setOutfitFeedback(
  ids: string[],
  verdict: OutfitFeedback['verdict'],
  database = db,
  context: Pick<OutfitFeedback, 'reason' | 'occasion'> = {},
): Promise<void> {
  await database.transaction(
    'rw',
    database.garments,
    database.feedback,
    async () => {
      if (
        ids.length < 2 ||
        ids.length > 8 ||
        new Set(ids).size !== ids.length ||
        (await database.garments.bulkGet(ids)).some((item) => !item)
      )
        throw new UserFacingError(
          'Ein Stück wurde entfernt. Bitte erstelle neue Vorschläge.',
        )
      if (
        (context.occasion && !OCCASIONS.includes(context.occasion)) ||
        (context.reason &&
          !['combination', 'colors', 'style', 'occasion', 'bold'].includes(
            context.reason,
          ))
      )
        throw new UserFacingError('Diese Bewertung ist ungültig.')
      const id = feedbackKey(ids, context.occasion)
      const previous = await database.feedback.get(id)
      await database.feedback.put({
        id,
        garmentIds: [...ids],
        verdict,
        updatedAt: new Date(
          Math.max(Date.now(), Date.parse(previous?.updatedAt ?? '') + 1 || 0),
        ).toISOString(),
        ...(context.occasion ? { occasion: context.occasion } : {}),
        ...(verdict === 'rejected' && context.reason
          ? { reason: context.reason }
          : {}),
      })
      const extra = (await database.feedback.count()) - 1000
      if (extra > 0)
        await database.feedback.orderBy('updatedAt').limit(extra).delete()
    },
  )
}
export async function toggleOutfitLike(
  ids: string[],
  database = db,
  occasion?: OutfitFeedback['occasion'],
): Promise<boolean> {
  return database.transaction(
    'rw',
    database.garments,
    database.feedback,
    async () => {
      const key = feedbackKey(ids, occasion),
        current = await database.feedback.get(key)
      if (current?.verdict === 'liked') {
        await database.feedback.delete(key)
        return false
      }
      // An older rating without occasion counts everywhere; taking back the
      // like it shows removes it.
      const general = occasion
        ? await database.feedback.get(outfitKey(ids))
        : undefined
      if (!current && general?.verdict === 'liked' && !general.occasion) {
        await database.feedback.delete(general.id)
        return false
      }
      await setOutfitFeedback(ids, 'liked', database, { occasion })
      return true
    },
  )
}
export async function updateOutfit(
  id: string,
  patch: { name: string; expectedUpdatedAt: string } | { favorite: boolean },
  database = db,
): Promise<void> {
  await database.transaction('rw', database.outfits, async () => {
    const existing = await database.outfits.get(id)
    if (!existing)
      throw new UserFacingError('Dieses Outfit wurde bereits entfernt.')
    if ('name' in patch && existing.updatedAt !== patch.expectedUpdatedAt)
      throw new UserFacingError(
        'Dieses Outfit wurde inzwischen geändert. Deine Eingabe bleibt hier sichtbar. Öffne das Outfit erneut, damit keine neueren Angaben überschrieben werden.',
      )
    const name = ('name' in patch ? patch.name : existing.name).trim()
    if (!name || name.length > 100)
      throw new UserFacingError(
        'Bitte gib einen Outfit-Namen mit höchstens 100 Zeichen ein.',
      )
    await database.outfits.update(id, {
      name,
      favorite: 'favorite' in patch ? patch.favorite : existing.favorite,
      updatedAt: new Date(
        Math.max(Date.now(), Date.parse(existing.updatedAt) + 1),
      ).toISOString(),
    })
  })
}
export async function savePreferences(
  styles: Preferences['styles'],
  colors: string[],
  database = db,
  expectedRevision?: string,
): Promise<void> {
  await database.transaction('rw', database.preferences, async () => {
    const current = await database.preferences.get('personal')
    if (
      expectedRevision !== undefined &&
      styleProfileRevision(current ?? DEFAULT_PREFERENCES) !== expectedRevision
    )
      throw new UserFacingError(
        'Deine Stilvorlieben wurden inzwischen geändert. Deine Auswahl bleibt hier erhalten. Schliesse das Fenster und öffne es erneut, damit keine neueren Angaben überschrieben werden.',
      )
    await updatePreferences(
      {
        styles: [...styles],
        colors: [...colors],
        ...(current?.styleProfile
          ? {
              styleProfile: {
                ...current.styleProfile,
                avoidColors: current.styleProfile.avoidColors.filter(
                  (color) => !colors.includes(color),
                ),
              },
            }
          : {}),
      },
      database,
    )
  })
}
export async function updatePreferences(
  patch: Partial<
    Pick<
      Preferences,
      | 'styles'
      | 'colors'
      | 'useWeather'
      | 'autoLaundry'
      | 'comfort'
      | 'displayName'
      | 'avatar'
      | 'backupReminder'
      | 'styleProfile'
      | 'shopping'
    >
  >,
  database = db,
): Promise<void> {
  await database.transaction('rw', database.preferences, async () => {
    const current =
      (await database.preferences.get('personal')) ?? DEFAULT_PREFERENCES
    await database.preferences.put({
      ...current,
      ...patch,
      ...('styles' in patch || 'colors' in patch || 'styleProfile' in patch
        ? { dailySelection: undefined }
        : {}),
      updatedAt: new Date(
        Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
      ).toISOString(),
    })
  })
}
export async function saveOutfitOptions(
  patch: Partial<OutfitOptions>,
  database = db,
): Promise<void> {
  await database.transaction('rw', database.preferences, async () => {
    const current =
      (await database.preferences.get('personal')) ?? DEFAULT_PREFERENCES
    await database.preferences.put({
      ...current,
      dailySelection: undefined,
      outfitOptions: {
        ...DEFAULT_OUTFIT_OPTIONS,
        ...current.outfitOptions,
        ...patch,
      },
      updatedAt: new Date(
        Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
      ).toISOString(),
    })
  })
}

export function styleProfileRevision(preferences: Preferences) {
  return JSON.stringify([
    preferences.styles,
    preferences.colors,
    preferences.styleProfile ?? null,
  ])
}
export async function saveStyleProfile(
  profile: StyleProfile,
  styles: Preferences['styles'],
  colors: string[],
  expectedRevision: string,
  database = db,
) {
  const parsed = parseStyleProfile(profile)
  if (
    styles.some((style) => !STYLES.includes(style)) ||
    colors.some((color) => !COLORS.some((c) => c.name === color)) ||
    colors.some((color) => parsed.avoidColors.includes(color))
  )
    throw new UserFacingError('Bitte prüfe deine Stilrichtungen und Farben.')
  await database.transaction('rw', database.preferences, async () => {
    const current =
      (await database.preferences.get('personal')) ?? DEFAULT_PREFERENCES
    if (styleProfileRevision(current) !== expectedRevision)
      throw new UserFacingError(
        'Dein Stilprofil wurde inzwischen geändert. Schliesse den Stilcheck und öffne ihn erneut.',
      )
    const updatedAt = new Date(
      Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
    ).toISOString()
    await database.preferences.put(
      parsed.status === 'skipped'
        ? {
            ...current,
            styleProfile: {
              ...(current.styleProfile ?? parsed),
              status: 'skipped',
            },
            updatedAt,
          }
        : {
            ...current,
            styles: [...new Set(styles)],
            colors: [...new Set(colors)],
            styleProfile: parsed,
            dailySelection: undefined,
            outfitOptions: {
              ...DEFAULT_OUTFIT_OPTIONS,
              ...current.outfitOptions,
              occasion: parsed.usualOccasion,
            },
            updatedAt,
          },
    )
  })
}

export async function removeOutfitFeedback(
  id: string,
  expectedUpdatedAt: string,
  database = db,
) {
  await database.transaction('rw', database.feedback, async () => {
    const current = await database.feedback.get(id)
    if (current && current.updatedAt !== expectedUpdatedAt)
      throw new UserFacingError(
        'Diese Bewertung wurde inzwischen geändert. Prüfe die aktuelle Rückmeldung.',
      )
    await database.feedback.delete(id)
  })
}

export const db = new WardrobeDatabase()
/** Trimmed and with valid optional fields only; throws without a name. */
function cleanGarment(
  draft: GarmentDraft,
  id: string,
  now: string,
  createdAt = now,
): Garment {
  const garment: Garment = {
    ...draft,
    name: draft.name.trim(),
    brand: draft.brand.trim(),
    notes: draft.notes.trim(),
    id,
    createdAt,
    updatedAt: now,
  }
  if (!isWarmth(garment.warmth)) delete garment.warmth
  if (garment.category !== 'Oberteile' || !isTopLayer(garment.layer))
    delete garment.layer
  const secondary = cleanSecondaryColors(draft.secondaryColors, draft.color)
  if (secondary.length) garment.secondaryColors = secondary
  else delete garment.secondaryColors
  if (!garment.name || garment.name.length > 100)
    throw new Error('Bitte gib einen Namen mit höchstens 100 Zeichen ein.')
  return garment
}
/**
 * Saves a piece. `plan` names what the free AI may still add afterwards
 * (photo-queue.ts); piece and job are written together. Without a plan an
 * open job ends: the person has decided everything.
 */
export async function saveGarment(
  draft: GarmentDraft,
  existing?: Garment,
  database = db,
  plan?: PhotoPlan,
): Promise<string> {
  const now = new Date(
    Math.max(Date.now(), Date.parse(existing?.updatedAt ?? '') + 1 || 0),
  ).toISOString()
  const garment = cleanGarment(
    draft,
    existing?.id ?? crypto.randomUUID(),
    now,
    existing?.createdAt,
  )
  await database.transaction(
    'rw',
    [database.garments, database.preferences, database.photoJobs],
    async () => {
      const current = await database.garments.get(garment.id)
      if (existing && !current)
        throw new UserFacingError(
          'Dieses Stück wurde inzwischen gelöscht. Deine Eingaben bleiben hier sichtbar; schliesse den Dialog und lege es bei Bedarf neu an.',
        )
      if (existing && current?.updatedAt !== existing.updatedAt)
        throw new UserFacingError(
          'Dieses Stück wurde inzwischen in einer anderen Ansicht geändert. Kopiere deine Eingaben und öffne es erneut, damit keine neueren Angaben verloren gehen.',
        )
      const items = await database.garments.toArray()
      assertWardrobeCapacity([
        ...items.filter((item) => item.id !== garment.id),
        garment,
      ])
      await database.garments.put(garment)
      const previous = await database.photoJobs.get(garment.id)
      const job = createPhotoJob(garment, plan, previous)
      if (job) await database.photoJobs.put(job)
      else if (previous) await database.photoJobs.delete(garment.id)
      const preferences = await database.preferences.get('personal')
      if (
        garment.inLaundry &&
        preferences?.dailySelection?.garmentIds.includes(garment.id)
      )
        await database.preferences.put({
          ...preferences,
          dailySelection: undefined,
          updatedAt: new Date(
            Math.max(Date.now(), Date.parse(preferences.updatedAt) + 1),
          ).toISOString(),
        })
    },
  )
  return garment.id
}
/**
 * Adds a cut-out to a piece, but only while the piece is exactly as it was
 * when the cut-out started (no edit in between). Without `replace` a piece
 * that already has a cut-out stays as it is; with it a new try replaces the
 * old cut-out (the original photo always stays). `color` updates the main
 * colour read from the cut-out. Returns false when nothing was written.
 */
export async function attachCutout(
  id: string,
  expectedUpdatedAt: string,
  cutout: Blob,
  database = db,
  options: { replace?: boolean; color?: string } = {},
): Promise<boolean> {
  return database.transaction(
    'rw',
    database.garments,
    database.photoJobs,
    async () => {
      const current = await database.garments.get(id)
      if (
        !current ||
        !current.photo ||
        (current.cutout && !options.replace) ||
        current.updatedAt !== expectedUpdatedAt
      )
        return false
      const next: Garment = {
        ...current,
        cutout,
        ...(options.color ? { color: options.color } : {}),
        updatedAt: new Date(
          Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
        ).toISOString(),
      }
      if (options.color) {
        // The main colour never repeats among the secondary ones.
        const secondary = cleanSecondaryColors(
          current.secondaryColors,
          options.color,
        )
        if (secondary.length) next.secondaryColors = secondary
        else delete next.secondaryColors
      }
      const items = await database.garments.toArray()
      assertWardrobeCapacity([...items.filter((item) => item.id !== id), next])
      await database.garments.put(next)
      // Done by hand: the background has nothing left to cut out here.
      const job = await database.photoJobs.get(id)
      if (job?.steps.includes('cutout')) {
        const rest = withoutStep(job, 'cutout')
        if (rest) await database.photoJobs.put(rest)
        else await database.photoJobs.delete(id)
      }
      return true
    },
  )
}
/**
 * Several new pieces in one step (first start, several photos): all or
 * nothing, within the wardrobe's capacity, each with its open photo job.
 */
export async function addGarments(
  entries: { draft: GarmentDraft; plan?: PhotoPlan }[],
  database = db,
): Promise<string[]> {
  const start = Date.now()
  // One after another by a millisecond, so the wardrobe keeps their order.
  const garments = entries.map(({ draft }, index) =>
    cleanGarment(
      draft,
      crypto.randomUUID(),
      new Date(start + index).toISOString(),
    ),
  )
  const jobs = garments.flatMap(
    (garment, index) => createPhotoJob(garment, entries[index].plan) ?? [],
  )
  await database.transaction(
    'rw',
    database.garments,
    database.photoJobs,
    async () => {
      assertWardrobeCapacity([
        ...(await database.garments.toArray()),
        ...garments,
      ])
      await database.garments.bulkAdd(garments)
      if (jobs.length) await database.photoJobs.bulkPut(jobs)
    },
  )
  return garments.map((item) => item.id)
}
/** The first start: the picked pieces, optionally with a plan for all. */
export const addStarterPieces = (
  drafts: GarmentDraft[],
  database = db,
  plan?: PhotoPlan,
) =>
  addGarments(
    drafts.map((draft) => ({ draft, plan })),
    database,
  )
/** Pieces to combine: without those whose category is still a guess. */
export async function sortedGarments(database = db): Promise<Garment[]> {
  const jobs = await database.photoJobs.toArray()
  const open = new Set(jobs.filter(isUnsorted).map((job) => job.id))
  const items = await database.garments.toArray()
  return open.size ? items.filter((item) => !open.has(item.id)) : items
}
/** Part of an outfit, a rating or today's choice. */
export async function garmentInUse(id: string, database = db) {
  const today = (await database.preferences.get('personal'))?.dailySelection
  return (
    !!today?.garmentIds.includes(id) ||
    (await database.outfits.where('garmentIds').equals(id).count()) > 0 ||
    (await database.feedback.where('garmentIds').equals(id).count()) > 0
  )
}
/**
 * Undo for a piece that was just added (e.g. from the search). Only while no
 * outfit, day or rating uses it, so nothing else is ever deleted with it.
 */
export async function undoAddedGarment(
  id: string,
  database = db,
): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.garments,
      database.outfits,
      database.feedback,
      database.preferences,
      database.photoJobs,
    ],
    async () => {
      if (!(await database.garments.get(id))) return
      if (await garmentInUse(id, database))
        throw new UserFacingError(
          'Das Stück wird schon in einem Outfit verwendet. Du kannst es im Profil aussortieren.',
        )
      await database.garments.delete(id)
      await database.photoJobs.delete(id)
    },
  )
}
export async function toggleFavorite(
  item: Garment,
  database = db,
): Promise<void> {
  await database.transaction('rw', database.garments, async () => {
    const current = await database.garments.get(item.id)
    if (current)
      await database.garments.update(item.id, {
        favorite: !current.favorite,
        updatedAt: new Date(
          Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
        ).toISOString(),
      })
  })
}
export function storageError(error: unknown): string {
  if (error instanceof UserFacingError) return error.message
  if (error instanceof Error && /quota/i.test(error.name + error.message)) {
    return 'Der Gerätespeicher ist voll. Sichere deine Daten und schaffe Platz, bevor du es erneut versuchst.'
  }
  // Safari keeps no photos in IndexedDB while browsing privately.
  const inner = (error as { inner?: unknown } | null)?.inner
  if (
    [error, inner].some(
      (item) => item instanceof Error && /blob/i.test(item.message),
    )
  ) {
    return 'Im privaten Surfen kann Safari keine Fotos speichern. Öffne MyStyle in einem normalen Tab oder vom Home-Bildschirm.'
  }
  return 'Die Daten konnten nicht lokal gespeichert werden. Bitte versuche es erneut. Prüfe, ob dein Browser lokale Speicherung erlaubt.'
}

/**
 * Sorts a piece out (or brings it back). It leaves suggestions and the
 * wardrobe list; worn days, looks and ratings that include it stay intact.
 */
export async function setArchived(
  id: string,
  archived: boolean,
  database = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.garments,
    database.preferences,
    async () => {
      const current = await database.garments.get(id)
      if (!current)
        throw new UserFacingError('Dieses Stück ist nicht mehr vorhanden.')
      const now = new Date(
        Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
      ).toISOString()
      const { archivedAt: _previous, ...rest } = current
      await database.garments.put(
        archived
          ? { ...rest, archivedAt: current.archivedAt ?? now, updatedAt: now }
          : { ...rest, updatedAt: now },
      )
      const preferences = await database.preferences.get('personal')
      if (archived && preferences?.dailySelection?.garmentIds.includes(id))
        await database.preferences.put({
          ...preferences,
          dailySelection: undefined,
          updatedAt: new Date(
            Math.max(Date.now(), Date.parse(preferences.updatedAt) + 1),
          ).toISOString(),
        })
    },
  )
}
export async function setLaundry(
  id: string,
  inLaundry: boolean,
  database = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.garments,
    database.preferences,
    async () => {
      const current = await database.garments.get(id)
      if (!current)
        throw new UserFacingError('Dieses Stück ist nicht mehr vorhanden.')
      const now = new Date(
        Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
      ).toISOString()
      await database.garments.update(id, {
        inLaundry,
        // Marking clean starts a fresh wear count for automatic laundry.
        ...(!inLaundry && current.inLaundry ? { washedAt: now } : {}),
        updatedAt: now,
      })
      const preferences = await database.preferences.get('personal')
      if (inLaundry && preferences?.dailySelection?.garmentIds.includes(id))
        await database.preferences.put({
          ...preferences,
          dailySelection: undefined,
          updatedAt: new Date(
            Math.max(Date.now(), Date.parse(preferences.updatedAt) + 1),
          ).toISOString(),
        })
    },
  )
}
