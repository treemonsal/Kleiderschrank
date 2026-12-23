import { useEffect, useRef, useState } from 'react'
import {
  Camera,
  ClipboardPaste,
  ImagePlus,
  LoaderCircle,
  Trash2,
} from 'lucide-react'
import { imagesFromClipboard } from './image-drop'
import {
  CATEGORIES,
  COLORS,
  MAX_SECONDARY_COLORS,
  SEASONS,
  STYLES,
  type Garment,
  type GarmentDraft,
} from './model'
import { preparePhoto } from './photos'
import { db, saveGarment, storageError } from './db'
import { haptic } from './haptics'
import { adoptPhotoRun, holdPhotoJob, resumePhotoJobs } from './photo-queue'
import { openAfterRun } from './photo-jobs'
import {
  AUTO_FIELDS,
  defaultName,
  isAutoField,
  PHOTO_STEPS,
  type AutoField,
  type PhotoJob,
  type PhotoPlan,
  type PhotoStep,
} from './photo-plan'
import type { PhotoRun } from './photo-run'
import { ErrorMessage, PhotoImage, Sheet } from './ui'
import { PhotoColorPicker } from './PhotoColorPicker'
import { BackgroundRemoval } from './BackgroundRemoval'
import { PhotoAssistant } from './PhotoAssistant'
import { readAIConnection, type PhotoAttributes } from './cloud-ai'
import { WARMTH_LABELS } from './warmth'
import { TOP_LAYERS, TOP_LAYER_LABELS, topLayer } from './layers'

const BLANK: GarmentDraft = {
  name: '',
  category: 'Oberteile',
  color: '',
  brand: '',
  seasons: [],
  styles: [],
  notes: '',
  favorite: false,
}
const isEmpty = (value: unknown) =>
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0)

export function Editor({
  item,
  onClose,
  onSaved,
  onBatch,
  incoming,
}: {
  item?: Garment
  onClose: () => void
  onSaved: () => void
  /** Several library photos at once go to the batch import. */
  onBatch?: (files: File[]) => void
  /** Images dragged in from another window or pasted. */
  incoming?: { files: File[]; key: number }
}) {
  const [draft, setDraft] = useState<GarmentDraft>(() =>
    item ? { ...item } : BLANK,
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [onlineBusy, setOnlineBusy] = useState(false)
  const [recognized, setRecognized] = useState(false)
  const [dirty, setDirty] = useState(false)
  // Only photos picked in this session start the AI automatically.
  const [freshPhoto, setFreshPhoto] = useState(false)
  const [photoRevision, setPhotoRevision] = useState(0)
  // Steps of the free AI whose result is not in this form yet. Saving hands
  // them to the background, so nobody waits for them.
  const [pending, setPending] = useState<PhotoStep[]>([])
  const run = useRef<PhotoRun | null>(null)
  // Steps whose result this form already has for its photo.
  const received = useRef(new Set<PhotoStep>())
  // What the person entered here is never filled in by the AI later.
  const touched = useRef(new Set<AutoField>())
  // The saved state this form started from, always together with the draft.
  const [base, setBase] = useState(item)
  const openJob = useRef<PhotoJob | undefined>(undefined)
  const loaded = useRef<Promise<void>>(Promise.resolve())
  const [storedCount, setStoredCount] = useState(0)
  const nextCamera = useRef<HTMLInputElement>(null)
  const storing = useRef<Promise<boolean>>(Promise.resolve(false))
  const library = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const photo = draft.cutout ?? draft.photo
  const canPaste = typeof navigator.clipboard?.read === 'function'
  function update<K extends keyof GarmentDraft>(
    key: K,
    value: GarmentDraft[K],
  ) {
    if (isAutoField(key)) touched.current.add(key)
    setDraft((previous) => ({ ...previous, [key]: value }))
    setDirty(true)
  }
  const finished = (step: PhotoStep) => {
    received.current.add(step)
    setPending((previous) => previous.filter((item) => item !== step))
  }
  // Results for a piece that is open here wait until this form is done, and
  // the form starts from what was filled in up to now.
  useEffect(() => {
    if (!item) return
    const release = holdPhotoJob(item.id)
    loaded.current = Promise.all([
      db.garments.get(item.id),
      db.photoJobs.get(item.id),
    ]).then(
      ([current, job]) => {
        openJob.current = job
        if (
          !current ||
          touched.current.size ||
          current.updatedAt === item.updatedAt
        )
          return
        setBase(current)
        setDraft({ ...current })
      },
      () => {},
    )
    return release
    // The form belongs to one piece for its whole life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  function receive(files: File[]) {
    if (files.length > 1 && onBatch && !item) onBatch(files)
    else void upload(files[0])
  }
  const receiveLatest = useRef(receive)
  receiveLatest.current = receive
  useEffect(() => {
    if (incoming?.files.length) receiveLatest.current(incoming.files)
  }, [incoming?.key, incoming?.files])
  const secondary = draft.secondaryColors ?? []
  function chooseMain(color: string) {
    update('color', color)
    // The main colour is never also a second colour; without one, none.
    update(
      'secondaryColors',
      color ? secondary.filter((name) => name !== color) : [],
    )
  }
  async function upload(file?: File) {
    if (!file) return
    setProcessing(true)
    setError('')
    try {
      update('photo', await preparePhoto(file))
      update('cutout', undefined)
      setFreshPhoto(true)
      received.current.clear()
      setPending(readAIConnection()?.enabled ? [...PHOTO_STEPS] : [])
      setRecognized(false)
      setPhotoRevision((previous) => previous + 1)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Das Bild konnte nicht geöffnet werden.',
      )
    } finally {
      setProcessing(false)
    }
  }
  /** What the free AI may still add after saving; never an own entry. */
  function photoPlan(): PhotoPlan | undefined {
    const job = openJob.current
    const same = draft.photo === base?.photo ? job : undefined
    const steps = PHOTO_STEPS.filter(
      (step) =>
        pending.includes(step) ||
        (same?.steps.includes(step) && !received.current.has(step)),
    )
    if (!steps.length) return undefined
    return {
      steps,
      open: AUTO_FIELDS.filter((key) => {
        if (key === 'name' && !draft.name.trim()) return true
        if (touched.current.has(key)) return false
        // A piece that was there before keeps every detail it already has.
        return !item || isEmpty(draft[key]) || (!!job && key in job.open)
      }),
      colorFromCutout: same?.colorFromCutout,
    }
  }
  async function store(): Promise<boolean> {
    const running = pending.length ? run.current : null
    // From here on closing this form no longer stops the analysis.
    if (running) running.kept = true
    setBusy(true)
    setError('')
    try {
      await loaded.current
      const id = await saveGarment(
        { ...draft, name: draft.name.trim() || defaultName(draft) },
        base,
        db,
        photoPlan(),
      )
      if (running) void adoptPhotoRun(id, running)
      else void resumePhotoJobs()
      return true
    } catch (err) {
      if (running) running.kept = false
      setError(storageError(err))
      return false
    } finally {
      setBusy(false)
    }
  }
  /** Saves and goes straight back to the camera for the next piece. */
  function storeAndNext() {
    haptic()
    // iOS opens the camera only inside the tap itself; saving runs meanwhile.
    nextCamera.current?.click()
    storing.current = store().then((stored) => {
      if (stored) {
        run.current = null
        received.current.clear()
        touched.current.clear()
        setStoredCount((count) => count + 1)
        setDraft(BLANK)
        setPending([])
        setFreshPhoto(false)
        setRecognized(false)
        setDirty(false)
        setPhotoRevision((previous) => previous + 1)
      }
      return stored
    })
  }
  // Leaving the camera without another photo: that was the last piece.
  const allStored = useRef(onSaved)
  allStored.current = onSaved
  useEffect(() => {
    const input = nextCamera.current
    const cancel = () =>
      void storing.current.then((stored) => stored && allStored.current())
    input?.addEventListener('cancel', cancel)
    return () => input?.removeEventListener('cancel', cancel)
  }, [])
  return (
    <Sheet
      title={item ? 'Stück bearbeiten' : 'Neues Stück'}
      eyebrow={storedCount ? `${storedCount} gespeichert` : 'Kleiderschrank'}
      className="has-sheet-footer"
      onClose={onClose}
      dirty={dirty}
      closeDisabled={busy || processing}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          haptic()
          void store().then((stored) => stored && onSaved())
        }}
      >
        <fieldset disabled={busy || processing} className="editor-fields">
          <div className={`photo-picker ${photo ? 'has-photo' : ''}`}>
            {photo ? (
              <PhotoImage
                photo={photo}
                fallbackPhoto={draft.photo}
                alt="Vorschau des Kleidungsstücks"
              />
            ) : (
              <div className="photo-picker-empty">
                <ImagePlus size={32} strokeWidth={1.3} />
                <p>Foto hinzufügen</p>
              </div>
            )}
            {processing && (
              <div className="processing">
                <LoaderCircle className="spin" /> Foto wird vorbereitet …
              </div>
            )}
          </div>
          <div className="photo-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => camera.current?.click()}
            >
              <Camera size={18} />
              Kamera
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => library.current?.click()}
            >
              <ImagePlus size={18} />
              Fotomediathek
            </button>
            {canPaste && (
              <button
                type="button"
                className="icon-button"
                aria-label="Bild aus der Zwischenablage einsetzen"
                disabled={processing}
                onClick={() =>
                  imagesFromClipboard().then(receive, (err: unknown) =>
                    setError(
                      err instanceof Error
                        ? err.message
                        : 'Das Bild konnte nicht eingesetzt werden.',
                    ),
                  )
                }
              >
                <ClipboardPaste size={19} />
              </button>
            )}
            {draft.photo && (
              <button
                type="button"
                className="icon-button"
                aria-label="Foto entfernen"
                onClick={() => {
                  update('photo', undefined)
                  update('cutout', undefined)
                  setPending([])
                  setRecognized(false)
                  setPhotoRevision((previous) => previous + 1)
                }}
              >
                <Trash2 size={19} />
              </button>
            )}
          </div>
          {draft.photo && (
            <PhotoAssistant
              key={`online-${photoRevision}`}
              photo={draft.photo}
              onBusy={setOnlineBusy}
              autoStart={freshPhoto}
              onRun={(next) => {
                run.current = next
                setPending(next.steps)
                void next.done.then(() => {
                  // Stopped or hopeless steps end here; a busy service gets
                  // its next chance after saving.
                  if (run.current === next && !next.kept)
                    setPending(openAfterRun(next))
                })
              }}
              onChoose={(blob) => {
                update('cutout', blob)
                finished('cutout')
              }}
              onAttributes={(values: PhotoAttributes) => {
                finished('attributes')
                const baseline = draft
                setDraft((current) => {
                  if (current.photo !== baseline.photo) return current
                  const next = { ...current }
                  for (const key of Object.keys(
                    values,
                  ) as (keyof PhotoAttributes)[]) {
                    if (
                      JSON.stringify(current[key]) ===
                      JSON.stringify(baseline[key])
                    )
                      Object.assign(next, { [key]: values[key] })
                  }
                  return next
                })
                setRecognized(true)
                setDirty(true)
              }}
            />
          )}
          {draft.photo && !onlineBusy && (
            <BackgroundRemoval
              key={photoRevision}
              photo={draft.photo}
              cutout={draft.cutout}
              onChoose={(blob) => update('cutout', blob)}
            />
          )}
          <input
            ref={library}
            type="file"
            accept="image/*"
            multiple={!item && !!onBatch}
            hidden
            aria-label="Foto aus Mediathek"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length > 1 && onBatch) onBatch(files)
              else void upload(files[0])
            }}
          />
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            aria-label="Kamerafoto"
            onChange={(e) => {
              void upload(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {recognized && (
            <p className="ai-ready" role="status">
              Angaben aus deinem Foto vorbereitet. Du kannst alles ändern.
            </p>
          )}
          <label className="field">
            Name
            <input
              autoComplete="off"
              maxLength={100}
              placeholder={defaultName(draft)}
              value={draft.name}
              onChange={(e) => update('name', e.target.value)}
            />
          </label>
          <div className="field-row">
            <label className="field">
              Kategorie
              <select
                value={draft.category}
                onChange={(e) =>
                  update('category', e.target.value as Garment['category'])
                }
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Marke
              <input
                maxLength={100}
                placeholder="Optional"
                value={draft.brand}
                onChange={(e) => update('brand', e.target.value)}
              />
            </label>
          </div>
          <div className="field">
            <span>
              Farbe{' '}
              <span className="optional">{draft.color || 'optional'}</span>
            </span>
            {draft.photo && (
              <PhotoColorPicker
                key={photoRevision}
                photo={draft.photo}
                onChoose={(color) => chooseMain(color)}
              />
            )}
            <div className="color-options">
              {COLORS.map((c) => (
                <button
                  type="button"
                  key={c.name}
                  className={`color-option ${draft.color === c.name ? 'selected' : ''}`}
                  aria-label={c.name}
                  aria-pressed={draft.color === c.name}
                  onClick={() =>
                    chooseMain(draft.color === c.name ? '' : c.name)
                  }
                >
                  <span style={{ background: c.hex }} />
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
          </div>
          {draft.color && (
            <div
              className="field secondary-colors"
              role="group"
              aria-label="Zweitfarben"
            >
              <span>
                Zweitfarben{' '}
                <span className="optional">
                  {secondary.length
                    ? secondary.join(', ')
                    : `optional, bis zu ${MAX_SECONDARY_COLORS}`}
                </span>
              </span>
              <div className="color-options compact">
                {COLORS.filter((c) => c.name !== draft.color).map((c) => {
                  const selected = secondary.includes(c.name)
                  return (
                    <button
                      type="button"
                      key={c.name}
                      className={`color-option ${selected ? 'selected' : ''}`}
                      aria-label={`Zweitfarbe ${c.name}`}
                      aria-pressed={selected}
                      disabled={
                        !selected && secondary.length >= MAX_SECONDARY_COLORS
                      }
                      onClick={() =>
                        update(
                          'secondaryColors',
                          selected
                            ? secondary.filter((name) => name !== c.name)
                            : [...secondary, c.name],
                        )
                      }
                    >
                      <span style={{ background: c.hex }} />
                      <span>{c.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="field">
            <span>
              Jahreszeiten <span className="optional">optional</span>
            </span>
            <div className="chips wrap">
              {SEASONS.map((season) => (
                <button
                  className={`chip ${draft.seasons.includes(season) ? 'active' : ''}`}
                  key={season}
                  type="button"
                  aria-pressed={draft.seasons.includes(season)}
                  onClick={() =>
                    update(
                      'seasons',
                      draft.seasons.includes(season)
                        ? draft.seasons.filter((s) => s !== season)
                        : [...draft.seasons, season],
                    )
                  }
                >
                  {season}
                </button>
              ))}
            </div>
          </div>
          {draft.category === 'Oberteile' && (
            <div className="field">
              <span id="layer-label">Art</span>
              <div
                className="chips wrap"
                role="group"
                aria-labelledby="layer-label"
              >
                {TOP_LAYERS.map((layer) => {
                  // Without a choice the name decides (layers.ts).
                  const current = topLayer(draft)
                  return (
                    <button
                      className={`chip ${current === layer ? 'active' : ''}`}
                      key={layer}
                      type="button"
                      aria-pressed={current === layer}
                      onClick={() => update('layer', layer)}
                    >
                      {TOP_LAYER_LABELS[layer]}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="field">
            <span id="warmth-label">
              Wärme <span className="optional">optional</span>
            </span>
            <div
              className="chips wrap"
              role="group"
              aria-labelledby="warmth-label"
            >
              {([1, 2, 3] as const).map((level) => (
                <button
                  className={`chip ${draft.warmth === level ? 'active' : ''}`}
                  key={level}
                  type="button"
                  aria-pressed={draft.warmth === level}
                  onClick={() =>
                    update('warmth', draft.warmth === level ? undefined : level)
                  }
                >
                  {WARMTH_LABELS[level]}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>
              Dein Stil <span className="optional">optional</span>
            </span>
            <div className="chips wrap">
              {STYLES.map((style) => (
                <button
                  className={`chip ${draft.styles.includes(style) ? 'active' : ''}`}
                  key={style}
                  type="button"
                  aria-pressed={draft.styles.includes(style)}
                  onClick={() =>
                    update(
                      'styles',
                      draft.styles.includes(style)
                        ? draft.styles.filter((s) => s !== style)
                        : [...draft.styles, style],
                    )
                  }
                >
                  {style}
                </button>
              ))}
            </div>
          </div>
          <label className="accessory-option">
            <input
              type="checkbox"
              checked={!!draft.inLaundry}
              onChange={(event) => update('inLaundry', event.target.checked)}
            />
            In der Wäsche · aus neuen Vorschlägen ausblenden
          </label>
          <label className="field">
            Notizen
            <textarea
              maxLength={2000}
              rows={3}
              placeholder="Material, Passform oder was dieses Stück besonders macht …"
              value={draft.notes}
              onChange={(e) => update('notes', e.target.value)}
            />
          </label>
        </fieldset>
        <div className="sheet-footer">
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <div className="sheet-footer-row">
            <button
              className="button primary full"
              type="submit"
              disabled={busy || processing || (!item && !dirty)}
            >
              {busy ? <LoaderCircle className="spin" size={18} /> : null}
              {busy
                ? 'Wird gespeichert …'
                : item
                  ? 'Änderungen speichern'
                  : 'In den Kleiderschrank legen'}
            </button>
            {!item && draft.photo && (
              <button
                className="icon-button save-next"
                type="button"
                aria-label="Speichern und nächstes Foto aufnehmen"
                disabled={busy || processing}
                onClick={storeAndNext}
              >
                <Camera size={22} strokeWidth={1.7} />
              </button>
            )}
          </div>
          <input
            ref={nextCamera}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            aria-label="Foto für das nächste Stück"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              void storing.current.then((stored) => {
                if (stored) void upload(file)
              })
            }}
          />
        </div>
      </form>
    </Sheet>
  )
}
