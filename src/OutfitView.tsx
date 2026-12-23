import { useMemo, useState } from 'react'
import { haptic } from './haptics'
import { useLiveQuery } from 'dexie-react-hooks'
import { Heart, Trash2 } from 'lucide-react'
import type { Garment } from './model'
import { db, saveOutfit, storageError, updateOutfit } from './db'
import { generateOutfits, missingOutfitMessage } from './generator'
import { dayIndex } from './rotation'
import {
  DEFAULT_PREFERENCES,
  DEFAULT_OUTFIT_OPTIONS,
  OCCASIONS,
  outfitKey,
  type OutfitOptions,
  type SavedOutfit,
} from './outfit-model'
import { ErrorMessage, Sheet } from './ui'
import { recentWear } from './wear-history'
import { localDay, wornCounts } from './calendar'
import { deleteOutfit } from './calendar-db'
import { weatherFresh } from './weather'
import { useClock, weatherForToday } from './useWeather'
import { LookBands } from './LookBands'
import { useViewState } from './view-memory'
import { chooseLookForToday } from './daily-choice'
import { lookTitle } from './swatch'
import { ManualLook } from './ManualLook'

function colorTitle(ids: string[], items: Garment[]) {
  return lookTitle(
    ids.flatMap((id) => items.find((i) => i.id === id) ?? []),
    'Neues Outfit',
  )
}

function SavedEditor({
  outfit,
  onClose,
  notify,
}: {
  outfit: SavedOutfit
  onClose: () => void
  notify: (message: string) => void
}) {
  const [name, setName] = useState(outfit.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  return (
    <Sheet
      title="Outfit bearbeiten"
      closeDisabled={busy}
      dirty={!busy && name !== outfit.name}
      eyebrow="Gespeichert"
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setError('')
          try {
            await updateOutfit(outfit.id, {
              name,
              expectedUpdatedAt: outfit.updatedAt,
            })
            notify('Der Outfit-Name wurde gespeichert.')
            onClose()
          } catch (error) {
            setError(storageError(error))
          } finally {
            setBusy(false)
          }
        }}
      >
        <label className="field">
          Outfit-Name
          <input
            required
            maxLength={100}
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <button
          className="button primary full outfit-save-name"
          disabled={busy || !name.trim()}
        >
          Name speichern
        </button>
      </form>
      {confirm ? (
        <div className="delete-confirm" role="alert">
          <p>
            Dieses Outfit und seine Kalendereinträge löschen? Deine
            Kleidungsstücke und dein Feedback bleiben erhalten.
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
                  await deleteOutfit(outfit.id)
                  notify('Das Outfit wurde gelöscht.')
                  onClose()
                } catch (error) {
                  setError(storageError(error))
                } finally {
                  setBusy(false)
                }
              }}
            >
              Outfit endgültig löschen
            </button>
          </div>
        </div>
      ) : (
        <button
          className="text-button outfit-delete"
          onClick={() => setConfirm(true)}
        >
          <Trash2 size={16} />
          Outfit löschen
        </button>
      )}
    </Sheet>
  )
}

export function OutfitView({
  items,
  mode,
  onAdd,
  onToday,
  notify,
}: {
  items: Garment[]
  /** Home composes new looks; the profile lists the saved ones. */
  mode: 'compose' | 'saved'
  onAdd: () => void
  onToday: () => void
  notify: (message: string) => void
}) {
  const state = useLiveQuery(
    () =>
      db.transaction(
        'r',
        db.outfits,
        db.preferences,
        db.feedback,
        db.calendar,
        db.weather,
        async () => ({
          outfits: (await db.outfits.toArray()).sort(
            (a, b) =>
              b.createdAt.localeCompare(a.createdAt) ||
              a.id.localeCompare(b.id),
          ),
          feedback: await db.feedback.toArray(),
          preferences:
            (await db.preferences.get('personal')) ?? DEFAULT_PREFERENCES,
          calendar: await db.calendar.toArray(),
          weather: await db.weather.get('local'),
        }),
      ),
    [],
    null,
  )
  const now = useClock()
  const today = localDay(new Date(now))
  const weather =
    state?.preferences.useWeather !== false &&
    state?.weather &&
    weatherFresh(state.weather.report, now)
      ? weatherForToday(state.weather, now)
      : undefined
  const [occasion, setOccasion] = useViewState<OutfitOptions['occasion']>(
    'outfits.occasion',
    'Alltag',
  )
  // Each press moves the rotation on, so other pieces get their turn.
  const [seed, setSeed] = useViewState<number | null>('outfits.seed', null)
  const [editing, setEditing] = useState<SavedOutfit | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options: OutfitOptions = {
    ...DEFAULT_OUTFIT_OPTIONS,
    includeAccessory:
      state?.preferences.outfitOptions?.includeAccessory ??
      DEFAULT_OUTFIT_OPTIONS.includeAccessory,
    occasion,
  }
  const candidate = useMemo(
    () =>
      seed !== null && state
        ? generateOutfits(
            items,
            options,
            state.preferences,
            state.feedback,
            seed,
            weather,
            wornCounts(state.calendar, state.outfits),
            {
              ...recentWear(state.calendar, state.outfits, today),
              turn: seed,
            },
          )[0]
        : undefined,
    // options is derived from occasion and the saved preferences.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, occasion, seed, state, weather, today],
  )
  async function action(callback: () => Promise<unknown>) {
    haptic('success')
    setBusy(true)
    setError('')
    try {
      await callback()
    } catch (error) {
      setError(storageError(error))
    } finally {
      setBusy(false)
    }
  }
  const pickForToday = (garmentIds: string[], lookOptions: OutfitOptions) =>
    action(async () => {
      await chooseLookForToday({
        garmentIds,
        options: lookOptions,
        versions: items.map((item) => ({
          id: item.id,
          updatedAt: item.updatedAt,
        })),
      })
      notify('Ist jetzt dein Tageslook.')
      onToday()
    })
  const name = (id: string) => items.find((item) => item.id === id)?.name
  // A hand-picked look keeps its accessory, or goes without one.
  const withAccessory = (ids: string[]): OutfitOptions => ({
    ...options,
    includeAccessory: ids.some(
      (id) => items.find((item) => item.id === id)?.category === 'Accessoires',
    ),
  })
  // „Zuletzt getragen“: most recently worn first, never worn after (newest).
  const byLastWorn = (state?.outfits ?? [])
    .map((outfit) => ({
      outfit,
      worn: state!.calendar
        .filter(
          (entry) =>
            entry.outfitId === outfit.id &&
            entry.status === 'worn' &&
            entry.day <= today,
        )
        .map((entry) => entry.day)
        .sort(),
    }))
    .sort(
      (a, b) =>
        (b.worn.at(-1) ?? '').localeCompare(a.worn.at(-1) ?? '') ||
        b.outfit.createdAt.localeCompare(a.outfit.createdAt) ||
        a.outfit.id.localeCompare(b.outfit.id),
    )
  const candidateSaved =
    !!candidate &&
    !!state?.outfits.some(
      (outfit) => outfitKey(outfit.garmentIds) === candidate.key,
    )
  return (
    <div className={`outfits-view outfits-${mode}`}>
      {!state ? (
        <p className="muted">Deine Outfits werden geladen …</p>
      ) : (
        <>
          {mode === 'compose' && (
            <section
              className="card look-composer"
              aria-label="Neu zusammenstellen"
            >
              <div className="outfit-tabs" role="group" aria-label="Anlass">
                {OCCASIONS.map((item) => (
                  <button
                    key={item}
                    className={occasion === item ? 'active' : ''}
                    aria-pressed={occasion === item}
                    onClick={() => {
                      setOccasion(item)
                      setSeed(null)
                    }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <button
                className="button primary full"
                disabled={busy}
                onClick={() => {
                  setSeed((seed ?? dayIndex(today)) + 1)
                  setError('')
                }}
              >
                Aus dem Kleiderschrank vorschlagen
              </button>
              {seed !== null && !candidate && (
                <div className="look-result" role="status">
                  <p>
                    {missingOutfitMessage(
                      items,
                      options,
                      weather,
                      state?.preferences.comfort,
                    )}
                  </p>
                  <button className="button secondary" onClick={onAdd}>
                    Kleiderschrank ergänzen
                  </button>
                </div>
              )}
              {candidate && (
                <article className="look-result" aria-label="Vorschlag">
                  <LookBands
                    ids={candidate.garmentIds}
                    items={items}
                    height={64}
                  />
                  <h2>{colorTitle(candidate.garmentIds, items)}</h2>
                  <p className="look-pieces">
                    {candidate.garmentIds.map(name).join(' · ')}
                  </p>
                  <div className="look-result-actions">
                    <button
                      className="button secondary"
                      disabled={busy || candidateSaved}
                      onClick={() =>
                        void action(async () => {
                          await saveOutfit(candidate.garmentIds, options)
                          notify(
                            `«${colorTitle(candidate.garmentIds, items)}» gespeichert.`,
                          )
                        })
                      }
                    >
                      {candidateSaved ? 'Gespeichert' : 'Speichern'}
                    </button>
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() =>
                        void pickForToday(candidate.garmentIds, options)
                      }
                    >
                      Für heute
                    </button>
                  </div>
                </article>
              )}
            </section>
          )}
          {mode === 'compose' && (
            <ManualLook
              items={items}
              busy={busy}
              isSaved={(ids) =>
                state.outfits.some(
                  (outfit) => outfitKey(outfit.garmentIds) === outfitKey(ids),
                )
              }
              onSave={(ids) =>
                void action(async () => {
                  await saveOutfit(ids, withAccessory(ids))
                  notify(`«${colorTitle(ids, items)}» gespeichert.`)
                })
              }
              onToday={(ids) => void pickForToday(ids, withAccessory(ids))}
              onAdd={onAdd}
            />
          )}
          {mode === 'saved' && (
            <div className="saved-looks">
              {byLastWorn.map(({ outfit, worn }, index) => {
                const last = worn.at(-1)
                return (
                  <article
                    className="saved-look"
                    key={outfit.id}
                    aria-label={outfit.name}
                  >
                    <LookBands ids={outfit.garmentIds} items={items} />
                    <div className="saved-outfit-heading">
                      <button
                        onClick={() => setEditing(outfit)}
                        aria-label={`${outfit.name} bearbeiten`}
                      >
                        <h3>
                          <small className="look-number" aria-hidden="true">
                            {String(index + 1).padStart(2, '0')}
                          </small>{' '}
                          {outfit.name}
                        </h3>
                        <span>
                          {outfit.occasion} · {worn.length}× · zuletzt{' '}
                          {last
                            ? new Date(`${last}T12:00:00`).toLocaleDateString(
                                'de-CH',
                                { day: 'numeric', month: 'short' },
                              )
                            : 'noch nie'}
                        </span>
                      </button>
                      <button
                        data-motion="heart"
                        className={`icon-button ${outfit.favorite ? 'is-favorite' : ''}`}
                        aria-label={`${outfit.name}: Outfit-Favorit`}
                        aria-pressed={outfit.favorite}
                        disabled={busy}
                        onClick={() =>
                          void action(async () => {
                            await db.transaction('rw', db.outfits, async () => {
                              const current = await db.outfits.get(outfit.id)
                              if (current)
                                await updateOutfit(outfit.id, {
                                  favorite: !current.favorite,
                                })
                            })
                          })
                        }
                      >
                        <Heart
                          size={19}
                          fill={outfit.favorite ? 'currentColor' : 'none'}
                        />
                      </button>
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() =>
                          void pickForToday(outfit.garmentIds, {
                            ...DEFAULT_OUTFIT_OPTIONS,
                            occasion: outfit.occasion,
                            season: outfit.season,
                            style: outfit.style,
                            includeAccessory: outfit.garmentIds.some(
                              (id) =>
                                items.find((item) => item.id === id)
                                  ?.category === 'Accessoires',
                            ),
                          })
                        }
                      >
                        Für heute
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
          {editing && (
            <SavedEditor
              outfit={editing}
              onClose={() => setEditing(null)}
              notify={notify}
            />
          )}
        </>
      )}
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </div>
  )
}
