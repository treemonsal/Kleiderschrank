import { AIProviderError } from './ai-errors'
import {
  AI_CONNECTION_CHANGED,
  AI_CONNECTION_KEY,
  readAIConnection,
  type AIConnection,
  type AIPartial,
} from './cloud-ai'
import { db, saveGarment } from './db'
import type { Garment, GarmentDraft } from './model'
import { readPhotoPixels } from './photo-color'
import {
  applyPhotoPart,
  countPhotoTry,
  dropPhotoJobs,
  duePhotoSteps,
  PhotoPause,
  photoProblem,
  photoStepFailed,
} from './photo-jobs'
import type { PhotoPlan, PhotoStep } from './photo-plan'
import { analyzeInto, PhotoRun } from './photo-run'
import { cutoutColor } from './product-search'

/*
 * Nobody waits for the free AI: a piece is saved at once, recognition and
 * cut-out go on here and fill in what is still open (photo-jobs.ts). Open
 * jobs live in IndexedDB, so the next start goes on where the last one
 * stopped. Each service gets one photo at a time (free services have
 * limits), but both services work side by side.
 */

interface Lane {
  tail: Promise<unknown>
  /** After a failure the photos behind it wait without asking. */
  pausedUntil: number
  /** Failures in a row without any connection. */
  lost: number
}
const lane = (): Lane => ({ tail: Promise.resolve(), pausedUntil: 0, lost: 0 })
const lanes = { attributes: lane(), cutout: lane(), server: lane() }
function pauseLane(lane: Lane, reason: unknown) {
  const kind = reason ? photoProblem(reason) : undefined
  const now = Date.now()
  lane.lost = kind === 'network' ? lane.lost + 1 : 0
  lane.pausedUntil =
    kind === 'network'
      ? now + Math.min(5_000 * 2 ** (lane.lost - 1), 300_000)
      : kind === 'limit'
        ? ((reason as AIProviderError).retryAt ?? now + 3_600_000)
        : kind === 'busy' || kind === 'unavailable'
          ? now + 60_000
          : 0
}
/** Runs of saved pieces in this window, until their outcome is written. */
const live = new Map<string, { run: PhotoRun; settled: Promise<void> }>()
/** Every queued run, saved or not, to stop when the consent is withdrawn. */
const queued = new Set<PhotoRun>()
/** Pieces open in the editor: results wait until it is closed or saved. */
const held = new Map<string, { free: Promise<void>; release: () => void }>()

/** Queues a photo behind the ones already waiting for the same service. */
export function queuePhotoRun(
  photo: Blob,
  connection: AIConnection,
  steps: PhotoStep[] = ['attributes', 'cutout'],
): PhotoRun {
  const run = new PhotoRun(steps)
  queued.add(run)
  // An own server answers both steps with one request.
  const work: [Lane, PhotoStep[]][] =
    connection.mode === 'community'
      ? steps.map((step) => [lanes[step], [step]])
      : [[lanes.server, steps]]
  const turns = work.map(([lane, part]) => {
    const turn = lane.tail.then(async () => {
      if (run.ended) return
      if (lane.pausedUntil > Date.now())
        return run.fail(part, new PhotoPause(lane.pausedUntil))
      for (const step of part) await run.onStart?.(step)
      if (run.ended) return
      await analyzeInto(run, photo, connection, part)
      if (!run.signal.aborted) pauseLane(lane, run.failures.get(part[0]))
    })
    lane.tail = turn.catch(() => {})
    return turn
  })
  void Promise.allSettled(turns).then(() => {
    queued.delete(run)
    run.end()
  })
  return run
}

/** Keeps results away from a piece while it is open in the editor. */
export function holdPhotoJob(id: string): () => void {
  let release!: () => void
  const free = new Promise<void>((resolve) => (release = resolve))
  const hold = { free, release }
  held.set(id, hold)
  return () => {
    if (held.get(id) === hold) held.delete(id)
    release()
  }
}

/** Waits until the piece is no longer open in the editor. */
export async function whenClosed(id: string) {
  while (held.has(id)) await held.get(id)!.free
}

async function write(id: string, revision: string, part: AIPartial) {
  const job = await db.photoJobs.get(id)
  const color =
    part.cutout && job?.colorFromCutout
      ? cutoutColor(await readPhotoPixels(part.cutout).catch(() => null))
      : ''
  await whenClosed(id)
  try {
    await applyPhotoPart(id, revision, { ...part, ...(color && { color }) })
  } catch {
    // No room for it (or the storage refused): the piece stays as it is.
    await photoStepFailed(
      id,
      revision,
      part.attributes ? 'attributes' : 'cutout',
      new AIProviderError('invalid'),
    )
  }
}

/** Lets a run finish for a piece that has just been saved. */
export function adoptPhotoRun(id: string, run: PhotoRun): Promise<void> {
  run.kept = true
  live.get(id)?.run.abort('replaced')
  const revision = db.photoJobs.get(id).then(
    (job) => job?.revision ?? '',
    () => '',
  )
  run.onStart = async (step) => countPhotoTry(id, await revision, step)
  let writes: Promise<unknown> = Promise.resolve()
  run.follow((part) => {
    writes = writes
      .then(async () => write(id, await revision, part))
      .catch(() => {})
  })
  const settled = run.done
    .then(async () => {
      await writes
      for (const [step, reason] of run.failures)
        await photoStepFailed(id, await revision, step, reason)
    })
    .catch(() => {})
    .then(() => {
      if (live.get(id)?.run === run) live.delete(id)
      void planNext()
    })
  live.set(id, { run, settled })
  lockWindow()
  return settled
}

/**
 * Saves a piece while its photo may still be worked on: from here on closing
 * the view no longer stops the run, its results follow the piece.
 */
export async function saveWithRun(
  draft: GarmentDraft,
  plan: PhotoPlan | undefined,
  run?: PhotoRun | null,
  existing?: Garment,
): Promise<string> {
  if (run) run.kept = true
  try {
    const id = await saveGarment(draft, existing, db, plan)
    if (run) void adoptPhotoRun(id, run)
    else void resumePhotoJobs()
    return id
  } catch (error) {
    if (run) run.kept = false
    throw error
  }
}

/** Stops the work for a piece that was taken back. */
export function stopPhotoJob(id: string) {
  live.get(id)?.run.abort('removed')
  live.delete(id)
}

const LOCK = 'mystyle-photo-queue'
let locked = false
/** One window works at a time, so two open ones never send a photo twice. */
function lockWindow() {
  if (locked || !navigator.locks) return
  locked = true
  void navigator.locks
    .request(LOCK, { ifAvailable: true }, async (lock) => {
      while (lock && live.size)
        await Promise.all([...live.values()].map((entry) => entry.settled))
    })
    .catch(() => {})
    .finally(() => (locked = false))
}
async function otherWindowWorks() {
  if (locked || !navigator.locks?.query) return false
  const state = await navigator.locks.query().catch(() => undefined)
  return !!state?.held?.some((lock) => lock.name === LOCK)
}

/**
 * The photo as a copy in memory: Safari deletes the file behind a stored one
 * as soon as the piece is written again, which happens while the other step
 * is still waiting for its turn.
 */
async function dueInMemory(id: string) {
  const due = await duePhotoSteps(id)
  if (!due) return undefined
  const bytes = await due.photo.arrayBuffer()
  return { ...due, photo: new Blob([bytes], { type: due.photo.type }) }
}

let resuming: Promise<unknown> = Promise.resolve()
/** Goes on with every open job that is due. Returns when they are queued. */
export function resumePhotoJobs(): Promise<unknown> {
  resuming = resuming
    .then(async () => {
      const connection = readAIConnection()
      if (!connection?.enabled) return dropPhotoJobs()
      // The connection coming back wakes the queue up again.
      if (navigator.onLine === false) return
      if (await otherWindowWorks()) return wakeUp(30_000)
      const jobs = await db.photoJobs.toArray()
      jobs.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      for (const { id } of jobs) {
        if (live.has(id)) continue
        // One unreadable photo must not hold up the pieces behind it.
        const due = await dueInMemory(id).catch(() => undefined)
        if (due && !live.has(id))
          void adoptPhotoRun(
            id,
            queuePhotoRun(due.photo, connection, due.steps),
          )
      }
      await planNext()
    })
    .catch(() => {})
  return resuming
}

/** Resolves once nothing runs for the piece any more (done or put off). */
export async function photoJobSettled(id: string) {
  await resumePhotoJobs()
  await live.get(id)?.settled
}

let timer: ReturnType<typeof setTimeout> | undefined
function wakeUp(delay: number) {
  clearTimeout(timer)
  timer = setTimeout(
    () => void resumePhotoJobs(),
    Math.min(Math.max(delay, 5_000), 86_400_000),
  )
}
/** While the app stays open, the next waiting job is tried on its own. */
async function planNext() {
  const waiting = (await db.photoJobs.toArray().catch(() => []))
    .filter((job) => job.steps.length && !live.has(job.id))
    .map((job) => job.waitUntil ?? 0)
  if (waiting.length) wakeUp(Math.min(...waiting) - Date.now())
  else clearTimeout(timer)
}

let known = ''
/** Starts the queue once per window: open jobs of the last visit go on. */
export function startPhotoQueue() {
  known = JSON.stringify(readAIConnection())
  const resume = () => {
    if (document.visibilityState === 'visible') void resumePhotoJobs()
  }
  const changed = (event: Event) => {
    const key = (event as StorageEvent).key
    if (event.type === 'storage' && key !== null && key !== AI_CONNECTION_KEY)
      return
    const next = JSON.stringify(readAIConnection())
    if (next === known) return
    known = next
    // Consent withdrawn or another service: whatever runs stops at once.
    for (const run of queued) run.abort('connection')
    for (const { run } of live.values()) run.abort('connection')
    live.clear()
    for (const lane of Object.values(lanes)) lane.pausedUntil = lane.lost = 0
    void resumePhotoJobs()
  }
  window.addEventListener('online', resume)
  window.addEventListener('storage', changed)
  window.addEventListener(AI_CONNECTION_CHANGED, changed)
  document.addEventListener('visibilitychange', resume)
  resume()
}
