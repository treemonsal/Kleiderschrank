import { useEffect, useRef, useState } from 'react'
import {
  Check,
  CircleAlert,
  Hourglass,
  LoaderCircle,
  Trash2,
} from 'lucide-react'
import { readAIConnection, type AIPartial } from './cloud-ai'
import { addGarments, storageError } from './db'
import { haptic } from './haptics'
import { CATEGORIES, type Category, type GarmentDraft } from './model'
import { preparePhoto } from './photos'
import { openAfterRun } from './photo-jobs'
import {
  AUTO_FIELDS,
  BLANK_DRAFT,
  defaultName,
  foundFor,
  isAutoField,
  type AutoField,
  type PhotoStep,
} from './photo-plan'
import { adoptPhotoRun, queuePhotoRun } from './photo-queue'
import type { PhotoRun } from './photo-run'
import { ErrorMessage, PhotoImage, Sheet } from './ui'

type Status = 'working' | 'later' | 'done' | 'failed'
interface Entry {
  key: string
  file: File
  /** The file could not be read as a photo. */
  broken?: boolean
  /** Steps of the free AI that are not in the draft yet. */
  pending: PhotoStep[]
  /** The run has ended; `pending` steps get another chance after saving. */
  ended?: boolean
  /** A step of the free AI brought nothing and will not either. */
  missed?: boolean
  /** Entered by hand, never filled in by the AI. */
  touched: ReadonlySet<AutoField>
  draft: GarmentDraft
}

/** The free services take one photo at a time; more would wait for ages. */
export const MAX_BATCH = 30

function status(entry: Entry): Status {
  if (entry.broken) return 'failed'
  if (!entry.draft.photo) return 'working'
  if (entry.pending.length) return entry.ended ? 'later' : 'working'
  return entry.missed ? 'failed' : 'done'
}

/**
 * Adds several photos at once. Recognition and cut-out start right away, but
 * nobody waits for them: "Alle speichern" works at any time, whatever is
 * still open goes on in the background (photo-queue.ts).
 */
export function BatchImport({
  files,
  onClose,
  onSaved,
}: {
  files: File[]
  onClose: () => void
  onSaved: (count: number) => void
}) {
  const [entries, setEntries] = useState<Entry[]>(() =>
    files.slice(0, MAX_BATCH).map((file, index) => ({
      key: `${index}-${file.name}-${file.size}`,
      file,
      pending: [],
      touched: new Set(),
      draft: { ...BLANK_DRAFT, name: `Neues Stück ${index + 1}` },
    })),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // Always current, also between a finished step and the next render.
  const latest = useRef(entries)
  const show = (next: Entry[]) => {
    latest.current = next
    setEntries(next)
  }
  const runs = useRef(new Map<string, PhotoRun>())
  const skipped = useRef(false)
  const prepared = useRef<Promise<void>>(Promise.resolve())
  const patch = (key: string, change: (entry: Entry) => Partial<Entry>) =>
    show(
      latest.current.map((entry) =>
        entry.key === key ? { ...entry, ...change(entry) } : entry,
      ),
    )
  const edit = (key: string, change: Partial<GarmentDraft>) =>
    patch(key, (entry) => ({
      draft: { ...entry.draft, ...change },
      touched: new Set([
        ...entry.touched,
        ...Object.keys(change).filter(isAutoField),
      ]),
    }))
  /** A finished step fills in what nobody has entered. */
  const receive = (key: string, part: AIPartial) =>
    patch(key, (entry) => ({
      draft: {
        ...entry.draft,
        ...(part.attributes && foundFor(part.attributes, entry.touched)),
        ...(part.cutout && { cutout: part.cutout }),
      },
      pending: entry.pending.filter((step) => !part[step]),
    }))

  useEffect(() => {
    let closed = false
    const connection = readAIConnection()
    // Photos are prepared on the device one after another; each one joins
    // the queue as soon as it is ready. Without the free AI nothing is sent.
    prepared.current = (async () => {
      for (const { key, file } of entries) {
        if (closed) return
        try {
          const photo = await preparePhoto(file)
          if (closed || !latest.current.some((entry) => entry.key === key))
            continue
          const run =
            connection?.enabled && !skipped.current
              ? queuePhotoRun(photo, connection)
              : undefined
          patch(key, (entry) => ({
            draft: { ...entry.draft, photo },
            pending: run ? [...run.steps] : [],
          }))
          if (!run) continue
          runs.current.set(key, run)
          run.follow((part) => receive(key, part))
          void run.done.then(() => {
            if (run.kept) return
            const pending = openAfterRun(run)
            patch(key, () => ({
              pending,
              ended: true,
              missed: run.failures.size > pending.length,
            }))
          })
        } catch {
          patch(key, () => ({ broken: true }))
        }
      }
    })()
    const running = runs.current
    return () => {
      closed = true
      for (const run of running.values()) if (!run.kept) run.abort('closed')
    }
    // Runs once for the files chosen when the sheet opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const analysing = entries.some(
    (entry) => entry.pending.length > 0 && !entry.ended,
  )
  function skipAnalysis() {
    // Pieces keep their original photo and stay editable. Photos still being
    // prepared are not sent any more either.
    skipped.current = true
    for (const run of runs.current.values()) run.abort('skipped')
    show(latest.current.map((entry) => ({ ...entry, pending: [] })))
  }

  const usable = entries.filter((entry) => !entry.broken)
  async function saveAll() {
    haptic('success')
    setSaving(true)
    setError('')
    try {
      // The last photos may still be on their way from the camera roll.
      await prepared.current
      const ready = latest.current.filter((entry) => entry.draft.photo)
      const kept = ready.map((entry) =>
        entry.pending.length ? runs.current.get(entry.key) : undefined,
      )
      for (const run of kept) if (run) run.kept = true
      try {
        const ids = await addGarments(
          ready.map(({ draft, pending, touched }) => ({
            draft: { ...draft, name: draft.name.trim() || defaultName(draft) },
            plan: {
              steps: pending,
              open: AUTO_FIELDS.filter((field) => !touched.has(field)),
            },
          })),
        )
        kept.forEach((run, index) => {
          if (run) void adoptPhotoRun(ids[index], run)
        })
      } catch (error) {
        for (const run of kept) if (run) run.kept = false
        throw error
      }
      const broken = latest.current.filter((entry) => entry.broken)
      if (!broken.length) return onSaved(ready.length)
      // Everything else is safe; what could not be read stays visible.
      show(broken)
      setError(
        `${ready.length === 1 ? '1 Stück ist' : `${ready.length} Stücke sind`} gespeichert. ${broken.length === 1 ? 'Dieses Foto lässt' : 'Diese Fotos lassen'} sich nicht öffnen.`,
      )
    } catch (error) {
      setError(storageError(error))
    } finally {
      setSaving(false)
    }
  }
  const doneCount = entries.filter(
    (entry) => status(entry) !== 'working',
  ).length
  return (
    <Sheet
      title={entries.length === 1 ? '1 Foto' : `${entries.length} Fotos`}
      eyebrow="Mehrere Stücke"
      className="has-sheet-footer"
      onClose={onClose}
      dirty={usable.length > 0}
      closeDisabled={saving}
    >
      <div className="batch">
        <div
          className="batch-progress"
          role="progressbar"
          aria-label="Fortschritt"
          aria-valuemin={0}
          aria-valuemax={entries.length}
          aria-valuenow={doneCount}
        >
          <span
            style={{ width: `${(doneCount / (entries.length || 1)) * 100}%` }}
          />
        </div>
        {files.length > MAX_BATCH && (
          <p className="micro-copy">
            Auf einmal gehen {MAX_BATCH} Fotos. Die übrigen{' '}
            {files.length - MAX_BATCH} fügst du danach hinzu.
          </p>
        )}
        <ul className="batch-list">
          {entries.map((entry) => {
            const state = status(entry)
            return (
              <li key={entry.key} className={`batch-item ${state}`}>
                <div className="batch-thumb">
                  {entry.draft.photo ? (
                    <PhotoImage
                      photo={entry.draft.cutout ?? entry.draft.photo}
                      fallbackPhoto={entry.draft.photo}
                      alt=""
                    />
                  ) : null}
                  <span className="batch-status" aria-hidden="true">
                    {state === 'working' ? (
                      <LoaderCircle size={16} className="spin" />
                    ) : state === 'later' ? (
                      <Hourglass size={16} />
                    ) : state === 'done' ? (
                      <Check size={16} />
                    ) : (
                      <CircleAlert size={16} />
                    )}
                  </span>
                </div>
                <div className="batch-fields">
                  <input
                    aria-label="Name"
                    maxLength={100}
                    disabled={saving}
                    value={entry.draft.name}
                    onChange={(event) =>
                      edit(entry.key, { name: event.target.value })
                    }
                  />
                  <select
                    aria-label="Kategorie"
                    disabled={saving}
                    value={entry.draft.category}
                    onChange={(event) =>
                      edit(entry.key, {
                        category: event.target.value as Category,
                      })
                    }
                  >
                    {CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`${entry.draft.name} entfernen`}
                  disabled={saving}
                  onClick={() => {
                    runs.current.get(entry.key)?.abort('removed')
                    show(
                      latest.current.filter((item) => item.key !== entry.key),
                    )
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </li>
            )
          })}
        </ul>
        {analysing && (
          <button type="button" className="text-button" onClick={skipAnalysis}>
            KI überspringen, Originalfotos verwenden
          </button>
        )}
        <div className="sheet-footer">
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <button
            type="button"
            className="button primary full"
            disabled={saving || !usable.length}
            onClick={() => void saveAll()}
          >
            {saving ? (
              <>
                <LoaderCircle size={18} className="spin" />
                Wird gespeichert …
              </>
            ) : (
              `Alle speichern (${usable.length})`
            )}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
