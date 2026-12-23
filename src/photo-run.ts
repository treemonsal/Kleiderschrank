import { AIProviderError } from './ai-errors'
import {
  analyzePhoto,
  type AIConnection,
  type AIPartial,
  type PhotoProblems,
} from './cloud-ai'
import { PHOTO_STEPS, type PhotoStep } from './photo-plan'

/** The reason per step inside an error thrown for the whole analysis. */
function problemsOf(error: unknown): PhotoProblems {
  const cause = error instanceof Error ? error.cause : undefined
  return cause && typeof cause === 'object' ? (cause as PhotoProblems) : {}
}

/**
 * One running analysis of one photo. It belongs to the view that started it
 * until the piece is saved; then it is kept and its results follow the piece
 * (photo-queue.ts), so a request is never thrown away and sent twice.
 */
export class PhotoRun {
  private controller = new AbortController()
  readonly signal = this.controller.signal
  readonly parts: AIPartial = {}
  readonly failures = new Map<PhotoStep, unknown>()
  /** Saved: closing the view must not stop it any more. */
  kept = false
  ended = false
  readonly done: Promise<void>
  private settle!: () => void
  private follower?: (part: AIPartial) => void
  /** Called right before a queued step really starts. */
  onStart?: (step: PhotoStep) => Promise<void>

  constructor(readonly steps: PhotoStep[]) {
    this.done = new Promise((resolve) => (this.settle = resolve))
  }
  /** Hands over what is finished so far and everything that follows. */
  follow(follower: (part: AIPartial) => void) {
    this.follower = follower
    for (const step of PHOTO_STEPS)
      if (this.parts[step]) follower({ [step]: this.parts[step] })
  }
  push(part: AIPartial) {
    if (this.ended) return
    for (const step of PHOTO_STEPS) {
      if (!part[step] || this.parts[step]) continue
      Object.assign(this.parts, { [step]: part[step] })
      this.follower?.({ [step]: part[step] })
    }
  }
  /** Notes why these steps brought nothing; finished ones stay finished. */
  fail(
    steps: readonly PhotoStep[],
    reason: unknown,
    problems: PhotoProblems = {},
  ) {
    if (this.ended) return
    for (const step of steps)
      if (!this.parts[step]) this.failures.set(step, problems[step] ?? reason)
  }
  end() {
    if (this.ended) return
    this.ended = true
    this.settle()
  }
  abort(reason?: unknown) {
    this.controller.abort(reason)
    this.end()
  }
}

/** An own server has no time limit of its own; nothing may wait for ever. */
const TIME_LIMIT = 10 * 60 * 1000

/**
 * Sends one request for the given steps and fills the run with its outcome.
 * Each finished step is handed over at once; a slow other one cannot take it
 * away again, not even when it runs into the time limit.
 */
export async function analyzeInto(
  run: PhotoRun,
  photo: Blob,
  connection: AIConnection,
  steps: readonly PhotoStep[] = run.steps,
): Promise<{ warnings: string[]; error?: unknown }> {
  const timer = setTimeout(() => {
    // Stopping ends the other service's step as well: it is still open, too.
    run.fail(run.steps, new AIProviderError('timeout'))
    run.abort('timeout')
  }, TIME_LIMIT)
  try {
    const result = await analyzePhoto(
      photo,
      connection,
      run.signal,
      steps.length > 1 ? 'all' : steps[0],
      (part) => run.push(part),
    )
    run.push(result)
    run.fail(steps, new AIProviderError('invalid'), result.problems)
    return { warnings: result.warnings }
  } catch (error) {
    run.fail(steps, error, problemsOf(error))
    return { warnings: [], error }
  } finally {
    clearTimeout(timer)
  }
}
