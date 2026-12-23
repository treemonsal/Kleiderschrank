import { AIProviderError, type AIProblemKind } from './ai-errors'
import type { AIPartial } from './cloud-ai'
import { assertWardrobeCapacity } from './constraints'
import { db, garmentInUse } from './db'
import { cleanSecondaryColors, type Garment } from './model'
import {
  AUTO_FIELDS,
  isUnsorted,
  MAX_PHOTO_JOB_AGE,
  MAX_PHOTO_TRIES,
  PHOTO_RETRY_WAITS,
  samePhoto,
  type PhotoJob,
  type PhotoStep,
} from './photo-plan'
import type { PhotoRun } from './photo-run'

const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b)

/** Ends a step; a guessed category stays marked until somebody looks at it. */
async function closeStep(
  job: PhotoJob,
  step: PhotoStep,
  database: typeof db,
  gaveUp = false,
) {
  const check = job.check || (gaveUp && step === 'attributes')
  const next: PhotoJob = {
    ...job,
    steps: job.steps.filter((item) => item !== step),
  }
  if (check && 'category' in job.open) next.check = true
  if (next.steps.length || isUnsorted(next)) await database.photoJobs.put(next)
  else await database.photoJobs.delete(job.id)
}

/**
 * Adds a finished step to a saved piece. The same protection as for a single
 * cut-out, but field by field, so a favourite or laundry tap in between does
 * not throw the work away: only details nobody has set and that still hold
 * the value the app put there, a cut-out only where there is none and the
 * photo is the same one. The original photo always stays.
 */
export async function applyPhotoPart(
  id: string,
  revision: string,
  part: AIPartial & { color?: string },
  database = db,
): Promise<boolean> {
  return database.transaction(
    'rw',
    [
      database.garments,
      database.photoJobs,
      database.outfits,
      database.feedback,
      database.preferences,
    ],
    async () => {
      const job = await database.photoJobs.get(id)
      if (!job || job.revision !== revision) return false
      const step: PhotoStep = part.attributes ? 'attributes' : 'cutout'
      if (!job.steps.includes(step)) return false
      const current = await database.garments.get(id)
      if (!current || !samePhoto(current.photo, job.photo)) {
        await database.photoJobs.delete(id)
        return false
      }
      const next: Garment = { ...current }
      const untouched = (key: (typeof AUTO_FIELDS)[number]) =>
        key in job.open && equal(current[key], job.open[key])
      if (part.attributes) {
        const found = part.attributes
        for (const key of AUTO_FIELDS)
          if (untouched(key) && key in found)
            Object.assign(next, { [key]: found[key] })
        // Already combined: the outfit relies on the category it has.
        if (
          next.category !== current.category &&
          (await garmentInUse(id, database))
        )
          next.category = current.category
      } else if (part.cutout) {
        if (!current.cutout) next.cutout = part.cutout
        if (part.color && untouched('color')) next.color = part.color
      }
      if (next.category !== 'Oberteile') delete next.layer
      const secondary = cleanSecondaryColors(next.secondaryColors, next.color)
      if (secondary.length) next.secondaryColors = secondary
      else delete next.secondaryColors
      const changed =
        next.cutout !== current.cutout ||
        AUTO_FIELDS.some((key) => !equal(next[key], current[key]))
      if (changed) {
        next.updatedAt = new Date(
          Math.max(Date.now(), Date.parse(current.updatedAt) + 1),
        ).toISOString()
        const items = await database.garments.toArray()
        assertWardrobeCapacity([
          ...items.filter((item) => item.id !== id),
          next,
        ])
        await database.garments.put(next)
      }
      await closeStep(job, step, database)
      return changed
    },
  )
}

/** Counted when a step really starts, so a crash can never loop for ever. */
export async function countPhotoTry(
  id: string,
  revision: string,
  step: PhotoStep,
  database = db,
) {
  await database.transaction('rw', database.photoJobs, async () => {
    const job = await database.photoJobs.get(id)
    if (job?.revision === revision)
      await database.photoJobs.put({
        ...job,
        tries: { ...job.tries, [step]: (job.tries[step] ?? 0) + 1 },
      })
  })
}

/** Not even asked: the service gets a break until then. */
export class PhotoPause extends Error {
  constructor(readonly until: number) {
    super('pause')
  }
}
export function photoProblem(reason: unknown): AIProblemKind {
  if (reason instanceof AIProviderError) return reason.kind
  // What fetch throws without a connection.
  return reason instanceof TypeError ? 'network' : 'unknown'
}
/**
 * When a failed step is tried again, or nothing if it is not worth it. A lost
 * connection and a used-up quota are not the photo's fault and cost no try.
 * An unusable answer or a refusal would only repeat itself.
 */
export function afterPhotoFailure(
  reason: unknown,
  tries: number,
  now = Date.now(),
): { waitUntil: number; tries: number } | undefined {
  if (reason instanceof PhotoPause) return { waitUntil: reason.until, tries }
  const kind = photoProblem(reason)
  if (kind === 'invalid' || kind === 'access') return undefined
  const retryAt = reason instanceof AIProviderError ? reason.retryAt : undefined
  const refund = Math.max(0, tries - 1)
  if (kind === 'network') return { waitUntil: now + 5_000, tries: refund }
  if (kind === 'limit')
    return { waitUntil: retryAt ?? now + 3_600_000, tries: refund }
  const wait = PHOTO_RETRY_WAITS[refund]
  return wait === undefined
    ? undefined
    : { waitUntil: Math.max(retryAt ?? 0, now + wait), tries }
}
/** Steps of an ended run that saving should still try again later. */
export const openAfterRun = (run: PhotoRun) =>
  run.signal.aborted
    ? []
    : run.steps.filter(
        (step) =>
          run.failures.has(step) &&
          !!afterPhotoFailure(run.failures.get(step), 0),
      )

export async function photoStepFailed(
  id: string,
  revision: string,
  step: PhotoStep,
  reason: unknown,
  database = db,
  now = Date.now(),
) {
  await database.transaction('rw', database.photoJobs, async () => {
    const job = await database.photoJobs.get(id)
    if (job?.revision !== revision || !job.steps.includes(step)) return
    const next = afterPhotoFailure(reason, job.tries[step] ?? 0, now)
    if (!next || now - Date.parse(job.createdAt) > MAX_PHOTO_JOB_AGE)
      return closeStep(job, step, database, true)
    await database.photoJobs.put({
      ...job,
      tries: { ...job.tries, [step]: next.tries },
      waitUntil: Math.max(job.waitUntil ?? 0, next.waitUntil),
    })
  })
}

/** Steps that may run now; tidies up what has become pointless. */
export async function duePhotoSteps(
  id: string,
  database = db,
  now = Date.now(),
): Promise<{ photo: Blob; revision: string; steps: PhotoStep[] } | undefined> {
  return database.transaction(
    'rw',
    database.garments,
    database.photoJobs,
    async () => {
      const job = await database.photoJobs.get(id)
      if (!job?.steps.length) return undefined
      const item = await database.garments.get(id)
      if (!item?.photo || !samePhoto(item.photo, job.photo)) {
        await database.photoJobs.delete(id)
        return undefined
      }
      let open = job
      for (const step of job.steps) {
        const done = step === 'cutout' && !!item.cutout
        const spent = (job.tries[step] ?? 0) >= MAX_PHOTO_TRIES
        if (!done && !spent) continue
        await closeStep(open, step, database, !done)
        open = (await database.photoJobs.get(id)) ?? { ...open, steps: [] }
      }
      if (!open.steps.length || (open.waitUntil ?? 0) > now) return undefined
      return { photo: item.photo, revision: open.revision, steps: open.steps }
    },
  )
}

/**
 * The free AI was switched off: nothing is sent any more, not even after it
 * is switched on again. Pieces keep their photo and what is known.
 */
export async function dropPhotoJobs(database = db) {
  await database.transaction('rw', database.photoJobs, async () => {
    for (const job of await database.photoJobs.toArray()) {
      if (!job.steps.length) continue
      if (isUnsorted(job))
        await database.photoJobs.put({ ...job, steps: [], check: true })
      else await database.photoJobs.delete(job.id)
    }
  })
}
