import type { PhotoAttributes } from './cloud-ai'
import type { Category, Garment, GarmentDraft } from './model'

/** Recognition fills in details, the cut-out removes the background. */
export type PhotoStep = 'attributes' | 'cutout'
export const PHOTO_STEPS: readonly PhotoStep[] = ['attributes', 'cutout']

/** Details recognition may fill in. */
export const AUTO_FIELDS = [
  'name',
  'category',
  'color',
  'brand',
  'seasons',
  'styles',
  'notes',
  'warmth',
  'layer',
] as const satisfies readonly (keyof Garment)[]
export type AutoField = (typeof AUTO_FIELDS)[number]
export const isAutoField = (key: string): key is AutoField =>
  (AUTO_FIELDS as readonly string[]).includes(key)

/** A new piece before anybody, person or AI, has said anything about it. */
export const BLANK_DRAFT: GarmentDraft = {
  name: '',
  category: 'Oberteile',
  color: '',
  brand: '',
  seasons: [],
  styles: [],
  notes: '',
  favorite: false,
}
/**
 * Details nobody has entered yet. A piece always needs a name, so a name that
 * was typed and removed again counts as open, too.
 */
export const openFields = (
  draft: Pick<GarmentDraft, 'name'>,
  touched: ReadonlySet<AutoField>,
): AutoField[] =>
  AUTO_FIELDS.filter(
    (key) => !touched.has(key) || (key === 'name' && !draft.name.trim()),
  )
/** What recognition found for the details that are still open. */
export const foundFor = (
  found: PhotoAttributes,
  open: readonly AutoField[],
): Partial<PhotoAttributes> =>
  Object.fromEntries(
    open.flatMap((key) => (key in found ? [[key, found[key]]] : [])),
  )

/** What the free AI may still add to a piece that is already saved. */
export interface PhotoPlan {
  steps: PhotoStep[]
  /** Details the person has not set; everything else is never touched. */
  open: AutoField[]
  /** Without a named colour (search) the cut-out decides the main colour. */
  colorFromCutout?: boolean
}

/**
 * An open job for one saved piece, kept next to it in IndexedDB so closing
 * the app loses nothing. Device-local like the sync state: never backed up.
 */
export interface PhotoJob {
  /** The garment's id. */
  id: string
  /** Results of an earlier photo or run never land in a newer job. */
  revision: string
  steps: PhotoStep[]
  /** Details nobody has set, with the value the app put there. */
  open: Partial<Pick<Garment, AutoField>>
  photo: { size: number; type: string }
  /** How often each step was really started. */
  tries: Partial<Record<PhotoStep, number>>
  /** Free service busy or out of quota: not before this time. */
  waitUntil?: number
  /** Recognition gave up and nobody chose the category: needs a look. */
  check?: boolean
  colorFromCutout?: boolean
  createdAt: string
}

/** Pause after the first, second and third failed try; then it is enough. */
export const PHOTO_RETRY_WAITS = [600_000, 3_600_000, 21_600_000]
export const MAX_PHOTO_TRIES = PHOTO_RETRY_WAITS.length + 1
export const MAX_PHOTO_JOB_AGE = 7 * 86400 * 1000

export const samePhoto = (
  a?: { size: number; type: string },
  b?: { size: number; type: string },
) => !!a && !!b && a.size === b.size && a.type === b.type

/** The job for a piece being saved, or none when nothing is left to do. */
export function createPhotoJob(
  item: Garment,
  plan: PhotoPlan | undefined,
  previous?: PhotoJob,
): PhotoJob | undefined {
  if (!plan || !item.photo) return undefined
  const steps = PHOTO_STEPS.filter(
    (step) => plan.steps.includes(step) && (step !== 'cutout' || !item.cutout),
  )
  if (!steps.length) return undefined
  const fills = steps.includes('attributes') || plan.colorFromCutout
  // An edit during the wait keeps the running request, if the photo stayed.
  const same = samePhoto(previous?.photo, item.photo) ? previous : undefined
  return {
    id: item.id,
    revision: same?.revision ?? crypto.randomUUID(),
    steps,
    open: fills
      ? Object.fromEntries(plan.open.map((key) => [key, item[key]]))
      : {},
    photo: { size: item.photo.size, type: item.photo.type },
    tries: same?.tries ?? {},
    ...(same?.waitUntil ? { waitUntil: same.waitUntil } : {}),
    ...(plan.colorFromCutout ? { colorFromCutout: true } : {}),
    createdAt: same?.createdAt ?? item.updatedAt,
  }
}

/** The category is still a guess: not ready for outfits yet. */
export const isUnsorted = (job: PhotoJob) =>
  'category' in job.open && (!!job.check || job.steps.includes('attributes'))

/** Ends a step; a guessed category stays marked until somebody looks at it. */
export function withoutStep(
  job: PhotoJob,
  step: PhotoStep,
  gaveUp = false,
): PhotoJob | undefined {
  const next: PhotoJob = {
    ...job,
    steps: job.steps.filter((item) => item !== step),
  }
  if (gaveUp && step === 'attributes' && 'category' in job.open)
    next.check = true
  return next.steps.length || isUnsorted(next) ? next : undefined
}

/** What the wardrobe shows on the piece. */
export type PhotoState = 'working' | 'waiting' | 'check'
export function photoState(
  job: PhotoJob,
  now = Date.now(),
  online = true,
): PhotoState {
  if (!job.steps.length) return 'check'
  return online && (job.waitUntil ?? 0) <= now ? 'working' : 'waiting'
}

const NOUNS: Record<Category, [string, 'e' | 'es']> = {
  Oberteile: ['Oberteil', 'es'],
  Hosen: ['Hose', 'e'],
  Kleider: ['Kleid', 'es'],
  Jacken: ['Jacke', 'e'],
  Schuhe: ['Schuhe', 'e'],
  Accessoires: ['Accessoire', 'es'],
}
/** A name nobody has to type: „Schwarze Hose“, „Blaues Oberteil“. */
export function defaultName(item: Pick<Garment, 'category' | 'color'>): string {
  const [noun, ending] = NOUNS[item.category]
  if (!item.color) return noun
  // „Rosa“ never changes, „Beige“ only takes the s.
  const color =
    item.color === 'Rosa' ? item.color : item.color.replace(/e$/, '') + ending
  return `${color} ${noun}`
}
