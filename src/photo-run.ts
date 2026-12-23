import type { AIPartial, PhotoProblems } from './cloud-ai'
import { PHOTO_STEPS, type PhotoStep } from './photo-plan'

/** The reason per step inside an error thrown for the whole analysis. */
export function problemsOf(error: unknown): PhotoProblems {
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
