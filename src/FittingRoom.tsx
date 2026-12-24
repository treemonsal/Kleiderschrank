import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, ChevronsUpDown, ImagePlus, LoaderCircle } from 'lucide-react'
import { readAIConnection } from './cloud-ai'
import { db, storageError, updatePreferences, readPreferences } from './db'
import { haptic } from './haptics'
import { Knopf, type KnopfMood } from './Knopf'
import { TOP_LAYERS, TOP_LAYER_LABELS, topLayer } from './layers'
import {
  CATEGORIES,
  COLORS,
  SINGULAR,
  type Garment,
  type GarmentDraft,
} from './model'
import { OutfitPieces } from './OutfitPieces'
import { PieceRow } from './PairingSuggestions'
import { readPhotoPixels } from './photo-color'
import { openAfterRun } from './photo-jobs'
import {
  BLANK_DRAFT,
  defaultName,
  foundFor,
  openFields,
  type AutoField,
  type PhotoStep,
} from './photo-plan'
import { queuePhotoRun, saveWithRun } from './photo-queue'
import type { PhotoRun } from './photo-run'
import { preparePhoto } from './photos'
import { dominantColor } from './product-search'
import { formality } from './styling-rules'
import { colorHex } from './swatch'
import { ErrorMessage, PhotoImage, Sheet } from './ui'
import { judge, type Verdict } from './verdict'
import { idlePieces } from './wear-stats'
import {
  DEFAULT_WEEKLY_HOURS,
  describeWork,
  parseAmount,
  type Wage,
} from './work-hours'

/** One question instead of two: a shirt and a pullover are different kinds. */
type Kind = Pick<GarmentDraft, 'category' | 'layer'>
const KINDS = CATEGORIES.flatMap((category): Kind[] =>
  category === 'Oberteile'
    ? TOP_LAYERS.map((layer) => ({ category, layer }))
    : [{ category }],
)
const kindLabel = ({ category, layer }: Kind) =>
  layer ? TOP_LAYER_LABELS[layer] : SINGULAR[category]

const ANSWERS: Record<Verdict['answer'], [string, KnopfMood]> = {
  yes: ['Ja', 'happy'],
  no: ['Nein', 'sad'],
  open: ['Noch kein Urteil', 'calm'],
}

/**
 * „Im Laden prüfen“: a photo of a piece in a shop, then three outfits with
 * the own wardrobe or a clear no (verdict.ts). Kind, colour and price can
 * always be entered by hand, so it works without a photo, without the free
 * AI and without a connection. Nothing is saved before „Gekauft“.
 */
export function FittingRoom({
  items,
  onClose,
  onOpen,
  onBought,
}: {
  items: Garment[]
  onClose: () => void
  onOpen: (id: string) => void
  onBought: () => void
}) {
  const data = useLiveQuery(async () => ({
    preferences: await readPreferences(),
    feedback: await db.feedback.toArray(),
    calendar: await db.calendar.toArray(),
    outfits: await db.outfits.toArray(),
  }))
  // Without a category nobody has said yet what the piece is.
  const [piece, setPiece] = useState<Partial<GarmentDraft>>({})
  const [price, setPrice] = useState('')
  const [recognition, setRecognition] = useState<'working' | 'failed'>()
  // Steps of the free AI that go on after buying (photo-queue.ts).
  const [pending, setPending] = useState<PhotoStep[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const touched = useRef(new Set<AutoField>())
  const priceTyped = useRef(false)
  const run = useRef<PhotoRun | null>(null)
  const stop = () => {
    if (!run.current?.kept) run.current?.abort()
    run.current = null
  }
  useEffect(() => stop, [])

  function recognize(photo: Blob) {
    const connection = readAIConnection()
    if (!connection?.enabled) return
    stop()
    const next = queuePhotoRun(photo, connection)
    run.current = next
    setPending(next.steps)
    setRecognition('working')
    next.follow(({ attributes, cutout }) => {
      if (run.current !== next) return
      setPending((steps) =>
        steps.filter((step) => !(step === 'attributes' ? attributes : cutout)),
      )
      if (cutout) setPiece((current) => ({ ...current, cutout }))
      if (!attributes) return
      setRecognition(undefined)
      if (attributes.price && !priceTyped.current)
        setPrice(attributes.price.toFixed(2).replace('.00', ''))
      setPiece((current) => {
        const found = foundFor(
          attributes,
          openFields({ name: current.name ?? '' }, touched.current),
        )
        // Unsure about the colour: the one read off the photo stays.
        return { ...current, ...found, color: found.color || current.color }
      })
    })
    void next.done.then(() => {
      if (run.current !== next || next.kept) return
      setPending(openAfterRun(next))
      if (!next.parts.attributes) setRecognition('failed')
    })
  }
  /** Every photo is a new piece: nothing of the last one stays. */
  async function take(file?: File) {
    if (!file) return
    stop()
    touched.current.clear()
    priceTyped.current = false
    setPiece({})
    setPrice('')
    setPending([])
    setRecognition(undefined)
    setBusy(true)
    setError('')
    try {
      const photo = await preparePhoto(file)
      const pixels = await readPhotoPixels(photo).catch(() => undefined)
      // What was entered by hand in the meantime stays.
      setPiece((current) => ({
        color: pixels && dominantColor(pixels),
        ...current,
        photo,
      }))
      recognize(photo)
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'Das Bild konnte nicht geöffnet werden.',
      )
    } finally {
      setBusy(false)
    }
  }
  function choose(change: Partial<GarmentDraft>, ...fields: AutoField[]) {
    for (const field of fields) touched.current.add(field)
    setPiece((current) => ({ ...current, ...change }))
  }

  const shown = useMemo<Garment | undefined>(() => {
    const { category, color } = piece
    if (!category || !color) return undefined
    const draft = { ...BLANK_DRAFT, ...piece, category, color }
    return {
      ...draft,
      name: draft.name || defaultName(draft),
      id: 'neu',
      createdAt: '',
      updatedAt: '',
    }
  }, [piece])
  const verdict = useMemo(
    () =>
      shown &&
      data &&
      judge(
        shown,
        items,
        data.preferences,
        data.feedback,
        idlePieces(items, data.calendar, data.outfits),
      ),
    [shown, items, data],
  )
  const amount = parseAmount(price, 100_000)
  async function buy() {
    if (!shown) return
    haptic()
    setBusy(true)
    setError('')
    const { id: _, createdAt: _c, updatedAt: _u, ...draft } = shown
    try {
      await saveWithRun(
        { ...draft, ...(amount ? { price: amount } : {}) },
        pending.length
          ? { steps: pending, open: openFields(draft, touched.current) }
          : undefined,
        pending.length ? run.current : null,
      )
      onBought()
    } catch (problem) {
      setError(storageError(problem))
      setBusy(false)
    }
  }

  const kind = KINDS.findIndex(
    ({ category, layer }) =>
      category === piece.category &&
      layer === topLayer({ ...piece, category, name: piece.name ?? '' }),
  )
  const photo = piece.cutout ?? piece.photo
  const [answer, mood] = ANSWERS[verdict?.answer ?? 'open']
  const camera = (
    <input
      type="file"
      accept="image/*"
      capture="environment"
      aria-label={piece.photo ? 'Nächstes Stück' : 'Foto aufnehmen'}
      onChange={(event) => {
        void take(event.target.files?.[0])
        event.target.value = ''
      }}
    />
  )
  return (
    <Sheet
      title="Im Laden prüfen"
      className="has-sheet-footer fitting-room"
      onClose={onClose}
      closeDisabled={busy}
    >
      <div className="fitting-piece">
        <label className="fitting-photo">
          {photo ? (
            <PhotoImage
              photo={photo}
              fallbackPhoto={piece.photo}
              alt="Stück aus dem Laden"
            />
          ) : (
            <ImagePlus size={28} strokeWidth={1.4} />
          )}
          <input
            type="file"
            accept="image/*"
            aria-label="Foto aus Galerie"
            onChange={(event) => {
              void take(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </label>
        <div className="fitting-facts">
          <label>
            <span>Art</span>
            {recognition === 'working' && !piece.category && (
              <LoaderCircle className="spin" size={16} aria-hidden="true" />
            )}
            <select
              value={kind}
              onChange={(event) =>
                choose(
                  { layer: undefined, ...KINDS[Number(event.target.value)] },
                  'category',
                  'layer',
                )
              }
            >
              {kind < 0 && (
                <option value={-1} disabled>
                  {recognition === 'working' ? 'Wird erkannt …' : 'Wählen'}
                </option>
              )}
              {KINDS.map((option, index) => (
                <option key={kindLabel(option)} value={index}>
                  {kindLabel(option)}
                </option>
              ))}
            </select>
            <ChevronsUpDown size={14} aria-hidden="true" />
          </label>
          <label>
            <span>Farbe</span>
            {piece.color && (
              <i
                style={{ background: colorHex(piece.color) }}
                aria-hidden="true"
              />
            )}
            <select
              value={piece.color ?? ''}
              onChange={(event) =>
                choose({ color: event.target.value }, 'color')
              }
            >
              {!piece.color && (
                <option value="" disabled>
                  Wählen
                </option>
              )}
              {COLORS.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <ChevronsUpDown size={14} aria-hidden="true" />
          </label>
          <label>
            <span>Preis</span>
            <input
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="CHF"
              size={9}
              maxLength={12}
              value={price}
              onChange={(event) => {
                priceTyped.current = true
                setPrice(event.target.value)
              }}
            />
          </label>
        </div>
      </div>
      {recognition === 'failed' && piece.photo && (
        <p className="fitting-note">
          Nicht erkannt.{' '}
          <button
            className="text-button"
            onClick={() => piece.photo && recognize(piece.photo)}
          >
            Nochmals versuchen
          </button>
        </p>
      )}
      <div aria-live="polite">
        {shown && verdict && (
          <section className="verdict" aria-label="Urteil">
            <header>
              <div>
                <h2>{answer}</h2>
                <p>{verdict.reason}</p>
              </div>
              <Knopf mood={mood} gear={[]} size={76} />
            </header>
          </section>
        )}
        {amount && data && (
          <WorkingTime price={amount} wage={data.preferences.wage} />
        )}
      </div>
      {shown && verdict && (
        <>
          <PieceRow
            title="Schon im Kleiderschrank"
            pieces={verdict.similar.slice(0, 3)}
            onOpen={onOpen}
          />
          {verdict.looks.length > 0 && (
            <div className="fitting-looks" role="group" aria-label="Outfits">
              {verdict.looks.map((look) => (
                <OutfitPieces
                  key={look.map((item) => item.id).join()}
                  ids={look.map((item) => item.id)}
                  items={look}
                  figure
                />
              ))}
            </div>
          )}
          {formality(shown) === undefined && (
            <p className="fitting-note">Nur nach Art und Farbe beurteilt.</p>
          )}
        </>
      )}
      <div className="sheet-footer">
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <div className="sheet-footer-row">
          <label
            className={`button ${verdict?.answer === 'yes' ? 'secondary' : 'primary'}`}
          >
            {busy ? (
              <LoaderCircle className="spin" size={18} />
            ) : (
              <Camera size={18} />
            )}
            {piece.photo ? 'Nächstes' : verdict ? 'Foto' : 'Foto aufnehmen'}
            {camera}
          </label>
          {verdict && (
            <button
              className={`button ${verdict.answer === 'yes' ? 'primary' : 'secondary'}`}
              disabled={busy}
              onClick={() => void buy()}
            >
              Gekauft
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}

/** The price as working time; the wage is asked once and stays here. */
function WorkingTime({ price, wage }: { price: number; wage?: Wage }) {
  const [editing, setEditing] = useState(false)
  const [monthly, setMonthly] = useState('')
  const [weekly, setWeekly] = useState('')
  const [error, setError] = useState('')
  if (!editing)
    return (
      <button
        className={`working-time${wage ? ' is-known' : ''}`}
        onClick={() => {
          setMonthly(wage ? String(wage.monthly) : '')
          setWeekly(String(wage?.weekly ?? DEFAULT_WEEKLY_HOURS))
          setError('')
          setEditing(true)
        }}
      >
        {wage ? describeWork(price, wage) : 'Preis in Arbeitsstunden'}
      </button>
    )
  return (
    <form
      className="wage-form"
      onSubmit={(event) => {
        event.preventDefault()
        const next = {
          monthly: parseAmount(monthly, 100_000),
          weekly: parseAmount(weekly, 80),
        }
        // Cleared on purpose: the wage is forgotten again.
        const cleared = !monthly.trim()
        if (!cleared && !(next.monthly && next.weekly))
          return setError('Gib Lohn und Stunden als Zahl ein.')
        haptic()
        void updatePreferences({
          wage: cleared ? undefined : (next as Wage),
        }).then(
          () => setEditing(false),
          (problem: unknown) => setError(storageError(problem)),
        )
      }}
    >
      <div className="field-row">
        <label className="field">
          Nettolohn im Monat
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="CHF"
            value={monthly}
            onChange={(event) => setMonthly(event.target.value)}
          />
        </label>
        <label className="field">
          Stunden pro Woche
          <input
            inputMode="decimal"
            autoComplete="off"
            value={weekly}
            onChange={(event) => setWeekly(event.target.value)}
          />
        </label>
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <button className="button secondary full" type="submit">
        Speichern
      </button>
    </form>
  )
}
