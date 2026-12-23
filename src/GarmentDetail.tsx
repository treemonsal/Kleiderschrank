import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Heart,
  LoaderCircle,
  Pencil,
  Scissors,
  Trash2,
} from 'lucide-react'
import { analyzePhoto, readAIConnection } from './cloud-ai'
import {
  attachCutout,
  db,
  deleteGarment,
  setArchived,
  setLaundry,
  storageError,
} from './db'
import { haptic } from './haptics'
import { TOP_LAYER_LABELS, topLayer } from './layers'
import type { Garment } from './model'
import { LaundryIcon } from './motion'
import { packshotCutout } from './packshot-cutout'
import { PairingSuggestions } from './PairingSuggestions'
import { stopPhotoJob } from './photo-queue'
import { ErrorMessage, GarmentPicture, Sheet } from './ui'
import { WARMTH_LABELS } from './warmth'
import { lastWorn, type WearStats } from './wear-stats'

/** One piece: photo, facts, what goes with it, and what can be done with it. */
export function GarmentDetail({
  item,
  items,
  preparing,
  wear,
  onOpen,
  onClose,
  onEdit,
  onFavorite,
  onDeleted,
  onArchived,
}: {
  item: Garment
  items: Garment[]
  /** The background already works on this photo. */
  preparing: boolean
  wear?: WearStats
  onOpen: (id: string) => void
  onClose: () => void
  onEdit: () => void
  onFavorite: () => Promise<void>
  onDeleted: () => void
  onArchived: (archived: boolean) => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [recutting, setCutting] = useState(false)
  const cutting = recutting || preparing
  const cutWork = useRef<AbortController | null>(null)
  // Closing the piece stops a running cut-out.
  useEffect(() => () => cutWork.current?.abort(), [])
  /** A new try when the first cut-out failed or looks wrong. */
  async function recut() {
    const controller = new AbortController()
    cutWork.current = controller
    setCutting(true)
    setError('')
    try {
      // Straight from the storage: Safari may no longer be able to read the
      // photo on screen once the piece has been written again.
      const current = await db.garments.get(item.id)
      if (!current?.photo) return
      // A shop photo needs no AI. Whoever taps again wants another result.
      const plain = current.cutout
        ? undefined
        : await packshotCutout(current.photo)
      const connection = readAIConnection()
      if (!plain && !connection?.enabled)
        throw new Error(
          'Dieses Foto lässt sich nur mit der kostenlosen KI freistellen. Du schaltest sie in den Einstellungen ein.',
        )
      const cutout =
        plain ??
        (
          await analyzePhoto(
            current.photo,
            connection!,
            controller.signal,
            'cutout',
          )
        ).cutout
      if (!cutout)
        throw new Error(
          'Das Freistellen hat kein Bild geliefert. Versuche es nochmals.',
        )
      const saved = await attachCutout(item.id, current.updatedAt, cutout, db, {
        replace: true,
      })
      if (!saved)
        setError('Das Stück wurde inzwischen geändert. Versuche es nochmals.')
    } catch (caught) {
      if (controller.signal.aborted) return
      setError(caught instanceof Error ? caught.message : storageError(caught))
    } finally {
      if (!controller.signal.aborted) setCutting(false)
    }
  }
  async function archive(archived: boolean) {
    setBusy(true)
    setError('')
    try {
      await setArchived(item.id, archived)
      onArchived(archived)
    } catch (err) {
      setError(storageError(err))
      setBusy(false)
    }
  }
  return (
    <Sheet
      title={item.name}
      eyebrow={item.category}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <div className="detail-body">
        <div className="detail-top">
          <div className="detail-photo">
            <GarmentPicture item={item} large />
            {item.inLaundry && (
              <span className="laundry-badge">In der Wäsche</span>
            )}
          </div>
          <div className="detail-wear">
            {wear?.lastWorn ? (
              <>
                <p className="detail-count">
                  {wear.count}
                  <span>× getragen</span>
                </p>
                <p className="muted">zuletzt {lastWorn(wear.lastWorn)}</p>
              </>
            ) : (
              <p className="muted">Noch nie getragen</p>
            )}
            {item.archivedAt && (
              <p className="detail-archived">
                Aussortiert am{' '}
                {new Date(item.archivedAt).toLocaleDateString('de-CH', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            )}
          </div>
        </div>
        <dl className="detail-facts">
          {(
            [
              [
                'Farbe',
                item.secondaryColors?.length
                  ? `${item.color}, dazu ${item.secondaryColors.join(', ')}`
                  : item.color,
              ],
              [
                'Art',
                item.category === 'Oberteile'
                  ? TOP_LAYER_LABELS[topLayer(item) ?? 'base']
                  : '',
              ],
              ['Marke', item.brand],
              ['Saison', item.seasons.join(', ')],
              ['Wärme', item.warmth ? WARMTH_LABELS[item.warmth] : ''],
              ['Stil', item.styles.join(', ')],
              ['Notiz', item.notes],
            ] as const
          )
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
        {!item.archivedAt && (
          <PairingSuggestions item={item} items={items} onOpen={onOpen} />
        )}
        {!item.archivedAt && (
          <div className="detail-toggles">
            <button
              className="button secondary laundry-toggle"
              data-motion="laundry"
              disabled={busy}
              aria-pressed={!!item.inLaundry}
              onClick={async () => {
                haptic()
                setBusy(true)
                setError('')
                try {
                  await setLaundry(item.id, !item.inLaundry)
                } catch (error) {
                  setError(storageError(error))
                } finally {
                  setBusy(false)
                }
              }}
            >
              <LaundryIcon size={16} />
              {item.inLaundry ? 'Aus der Wäsche nehmen' : 'In die Wäsche legen'}
            </button>
            {item.photo && (
              <button
                className="icon-button detail-recut"
                aria-label={cutting ? 'Wird freigestellt' : 'Neu freistellen'}
                disabled={busy || cutting}
                onClick={() => void recut()}
              >
                {cutting ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <Scissors size={18} strokeWidth={1.6} />
                )}
              </button>
            )}
            <button
              data-motion="heart"
              className={`icon-button detail-heart ${item.favorite ? 'is-favorite' : ''}`}
              aria-label={
                item.favorite ? 'Favorit entfernen' : 'Als Favorit markieren'
              }
              aria-pressed={item.favorite}
              disabled={busy}
              onClick={async () => {
                haptic()
                setBusy(true)
                setError('')
                try {
                  await onFavorite()
                } catch (error) {
                  setError(storageError(error))
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Heart
                size={18}
                strokeWidth={1.5}
                fill={item.favorite ? 'currentColor' : 'none'}
              />
            </button>
          </div>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {confirm ? (
          <div className="delete-confirm" role="alert">
            <h4>Dieses Stück endgültig löschen?</h4>
            <p>
              Outfits, Kalendereinträge und Bewertungen mit diesem Stück werden
              ebenfalls gelöscht. Aussortiert bleibt dein Journal vollständig.
            </p>
            <div className="photo-actions">
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => setConfirm(false)}
              >
                Behalten
              </button>
              <button
                className="button danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await deleteGarment(item.id)
                    stopPhotoJob(item.id)
                    onDeleted()
                  } catch (err) {
                    setError(storageError(err))
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                {busy ? 'Wird gelöscht …' : 'Endgültig löschen'}
              </button>
            </div>
          </div>
        ) : (
          <div className="detail-actions">
            {item.archivedAt ? (
              <>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void archive(false)}
                >
                  <ArchiveRestore size={17} />
                  Zurückholen
                </button>
                <button
                  className="icon-button delete-button"
                  aria-label="Stück löschen"
                  disabled={busy}
                  onClick={() => setConfirm(true)}
                >
                  <Trash2 size={19} />
                </button>
              </>
            ) : (
              <>
                <button className="button primary" onClick={onEdit}>
                  <Pencil size={17} />
                  Bearbeiten
                </button>
                <button
                  className="icon-button archive-button"
                  aria-label="Aussortieren"
                  disabled={busy}
                  onClick={() => void archive(true)}
                >
                  <Archive size={19} />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}
