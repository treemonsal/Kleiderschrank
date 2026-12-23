import { useEffect, useMemo, useRef, useState } from 'react'
import { haptic } from './haptics'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Check,
  Plus,
  CloudSun,
  CloudOff,
  Leaf,
  Tag,
  Trash2,
} from 'lucide-react'
import type { Garment } from './model'
import { db, storageError } from './db'
import { OutfitRating } from './OutfitRating'
import { StyleProfileCard } from './StyleProfile'
import { StarterPicker } from './StarterPicker'
import {
  DEFAULT_PREFERENCES,
  isCompleteOutfit,
  feedbackKey,
  outfitKey,
} from './outfit-model'
import { chooseDailyOutfit } from './daily-outfit'
import { localDay, weekDays, type CalendarEntry } from './calendar'
import { dayColors } from './calendar-colors'
import { DayNumber, calendarDayDescription } from './DayCalendar'
import { PlanEditor } from './CalendarView'
import {
  deleteCalendarEntry,
  markWorn,
  restoreCalendarEntry,
  undoWorn,
  type WornUndo,
} from './calendar-db'
import { weatherFresh, weatherLabel } from './weather'
import { useClock } from './useWeather'
import { WeatherPanel } from './WeatherPanel'
import { useFitText } from './useFitText'
import { ratingFor } from './personalization'
import { DailyRefinement } from './DailyRefinement'
import { OutfitSwap } from './OutfitSwap'
import { Knopf } from './Knopf'
import { gearFor, gearLabel } from './knopf'
import { recentWear } from './wear-history'
import { OutfitPieces } from './OutfitPieces'
import { ErrorMessage, Sheet } from './ui'
import { lookTitle } from './swatch'

export function DailyOutfit({
  items,
  day,
  onSelectDay,
  onOpen,
  onOutfits,
  onAdd,
  notify,
}: {
  items: Garment[]
  day: string
  onSelectDay: (day: string) => void
  onOpen: (id: string) => void
  onOutfits: () => void
  onAdd: () => void
  notify: (message: string) => void
}) {
  const state = useLiveQuery(() =>
    db.transaction(
      'r',
      db.preferences,
      db.feedback,
      db.outfits,
      db.calendar,
      db.weather,
      async () => ({
        preferences:
          (await db.preferences.get('personal')) ?? DEFAULT_PREFERENCES,
        feedback: await db.feedback.toArray(),
        outfits: await db.outfits.toArray(),
        calendar: await db.calendar.toArray(),
        weather: await db.weather.get('local'),
      }),
    ),
  )
  const now = useClock(),
    today = localDay(new Date(now))
  const isToday = day === today,
    past = day < today
  const forecast =
    day >= today
      ? state?.weather?.report.days.find((item) => item.day === day)
      : undefined
  const fresh =
    !!state?.weather && weatherFresh(state.weather.report, now) && !!forecast
  const entry = state?.calendar.find((entry) => entry.day === day)
  const recorded = state?.outfits.find(
    (outfit) => outfit.id === entry?.outfitId,
  )
  const automatic = useMemo(
    () =>
      state && isToday && !entry
        ? chooseDailyOutfit(
            items,
            state.preferences,
            state.feedback,
            state.outfits,
            state.calendar,
            day,
            state.preferences.useWeather !== false && fresh
              ? forecast
              : undefined,
          )
        : undefined,
    [state, items, day, isToday, entry, fresh, forecast],
  )
  const look = recorded
    ? {
        garmentIds: recorded.garmentIds,
        options: {
          occasion: entry?.occasion ?? recorded.occasion,
          season: recorded.season,
          style: recorded.style,
          includeAccessory: recorded.garmentIds.some(
            (id) =>
              items.find((item) => item.id === id)?.category === 'Accessoires',
          ),
        },
        reasons: [] as string[],
        missing: undefined,
      }
    : automatic
  const complete =
    !!look &&
    isCompleteOutfit(
      look.garmentIds.flatMap(
        (id) => items.find((item) => item.id === id) ?? [],
      ),
    ) &&
    look.garmentIds.every((id) => items.some((item) => item.id === id))
  const [weatherOpen, setWeatherOpen] = useState(false)
  const [editing, setEditing] = useState<{
    day: string
    entry?: CalendarEntry
  } | null>(null)
  const [previewIds, setPreviewIds] = useState<string[]>()
  const [undo, setUndo] = useState<WornUndo | null>(null)
  const [removed, setRemoved] = useState<CalendarEntry | null>(null)
  const [swapping, setSwapping] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setError('')
    setUndo(null)
  }, [day])
  const emptyDay = !!state && !isToday && !(look?.garmentIds.length ?? 0)
  const date = new Intl.DateTimeFormat('de-CH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(day.slice(0, 4) !== today.slice(0, 4)
      ? { year: 'numeric' as const }
      : {}),
  }).format(new Date(`${day}T12:00:00`))
  const worn = entry?.status === 'worn' && day <= today
  const gear = gearFor(isToday && fresh ? forecast : undefined)
  const hour = new Date(now).getHours()
  const weekday = new Intl.DateTimeFormat('de-CH', { weekday: 'long' }).format(
    new Date(`${day}T12:00:00`),
  )
  const shortDate = new Intl.DateTimeFormat('de-CH', {
    day: 'numeric',
    month: 'long',
    ...(day.slice(0, 4) !== today.slice(0, 4)
      ? { year: 'numeric' as const }
      : {}),
  }).format(new Date(`${day}T12:00:00`))
  const dateRef = useRef<HTMLSpanElement>(null)
  useFitText(dateRef, shortDate)
  function select(next: string) {
    if (!busy) {
      onSelectDay(next)
    }
  }
  function editDay() {
    // Keep the revision that the user opened. A live update from another
    // window must not remount this form and replace its unsaved draft.
    setEditing({ day, entry })
  }
  // After removing a plan: the day may show the automatic outfit again, so
  // the undo appears wherever the day is drawn.
  const restoreLine = removed?.day === day && !entry && (
    <p className="worn-line">
      <span>Planung entfernt</span>
      <button
        className="text-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError('')
          try {
            await restoreCalendarEntry(removed)
            setRemoved(null)
          } catch (error) {
            setError(storageError(error))
          } finally {
            setBusy(false)
          }
        }}
      >
        Rückgängig
      </button>
    </p>
  )
  const colorTitle = lookTitle(
    (look?.garmentIds ?? []).flatMap(
      (id) => items.find((item) => item.id === id) ?? [],
    ),
    'Dein Outfit für heute',
  )
  const badge = entry
    ? worn
      ? 'Bestätigt getragen'
      : past
        ? 'Geplant · nicht bestätigt'
        : 'Eingeplant'
    : isToday
      ? ''
      : past
        ? 'Rückblick'
        : 'Planung'
  return (
    <>
      <div className="home-greeting home-day-summary journal-day-head">
        <div className="journal-date">
          <span className={`kicker${isToday ? ' is-today' : ''}`}>
            {weekday}
            {isToday ? ' · heute' : ''}
          </span>
          {/* Shrinks only when a long month would reach the weather. */}
          <span className="home-date" ref={dateRef}>
            {shortDate}
          </span>
        </div>
        {!isToday ? (
          <button
            className="text-button return-today"
            disabled={busy}
            onClick={() => select(today)}
          >
            Zu heute
          </button>
        ) : (
          <button
            className="home-weather"
            onClick={() => setWeatherOpen(true)}
            aria-label="Wetter anzeigen und Ort ändern"
            aria-describedby="home-weather-now"
          >
            {/* Two lines like the date beside it: a small label over the
                larger value, so both blocks share their top and baseline. */}
            <Knopf
              gear={gear}
              mood={worn ? 'happy' : hour >= 23 || hour < 5 ? 'sleep' : 'calm'}
              size={52}
            />
            {state?.weather && forecast ? (
              <span className="home-weather-text" id="home-weather-now">
                <small className="home-weather-label">
                  {fresh ? weatherLabel(forecast.code) : 'Stand veraltet'}
                  <span className="sr-only">
                    , {state.weather.location.name}
                    {gear.length > 0 && `. Nimm mit: ${gearLabel(gear)}`}
                  </span>
                </small>
                <span className="home-weather-line">
                  <span className="weather-range">
                    {Math.round(forecast.min)}°–{Math.round(forecast.max)}°
                  </span>
                </span>
              </span>
            ) : (
              <span className="home-weather-text" id="home-weather-now">
                {state?.weather && (
                  <small className="home-weather-label">Nicht aktuell</small>
                )}
                <span className="home-weather-line">
                  <span className="weather-range">Wetter</span>
                </span>
              </span>
            )}
          </button>
        )}
      </div>
      <section
        className="home-timeline"
        aria-label="Deine Tage"
        data-day-busy={busy ? 'true' : undefined}
      >
        <span className="sr-only" role="status">
          {date}
        </span>
        <div
          className="home-week-strip"
          role="group"
          aria-label="Tage auswählen"
        >
          {weekDays(day).map((value, index) => {
            if (!value) return <span key={index} />
            const record = state?.calendar.find((entry) => entry.day === value),
              colors = dayColors(record, state?.outfits ?? [], items, today)
            return (
              <button
                key={value}
                disabled={busy}
                aria-label={calendarDayDescription(
                  value,
                  record,
                  colors,
                  today,
                )}
                aria-current={value === today ? 'date' : undefined}
                aria-pressed={value === day}
                className={value === day ? 'selected' : ''}
                onClick={() => select(value)}
              >
                <small aria-hidden="true">
                  {new Date(`${value}T12:00:00`).toLocaleDateString('de-CH', {
                    weekday: 'short',
                  })}
                </small>
                <DayNumber
                  day={value}
                  entry={record}
                  colors={colors}
                  today={today}
                />
              </button>
            )
          })}
        </div>
      </section>
      <div className="day-slide-viewport">
        <section
          className="daily-look day-slide"
          aria-label="Dein Tageslook"
          data-day={day}
          data-day-busy={busy ? 'true' : undefined}
        >
          {!emptyDay &&
            (state || isToday) &&
            (items.length > 0 || !isToday) && (
              <header>
                {badge && (
                  <p className="eyebrow">
                    <span>{badge}</span>
                  </p>
                )}
                <h1>
                  {recorded?.name ?? (isToday ? colorTitle : 'Vergangener Tag')}
                </h1>
                {entry && !worn && past ? (
                  <p className="muted">Geplant, noch nicht bestätigt.</p>
                ) : null}
              </header>
            )}
          {!state && items.length > 0 ? (
            <p role="status">Dein Tageslook wird geladen …</p>
          ) : state && look?.garmentIds.length ? (
            <>
              <div className="daily-context">
                {[
                  look.options.occasion,
                  !entry && state.preferences.useWeather !== false && fresh
                    ? 'Wetter berücksichtigt'
                    : !entry &&
                        state.preferences.useWeather !== false &&
                        state.weather &&
                        !fresh
                      ? 'Wetter veraltet · nicht verwendet'
                      : '',
                ]
                  .filter(Boolean)
                  .map((label) => (
                    <span key={label} className="context-chip">
                      {label.startsWith('Wetter berücksichtigt') ? (
                        <CloudSun size={14} />
                      ) : label.includes('Wetter') ? (
                        <CloudOff size={14} />
                      ) : label === look.options.occasion ? (
                        <Tag size={14} />
                      ) : (
                        <Leaf size={14} />
                      )}
                      {label}
                    </span>
                  ))}
              </div>
              <OutfitPieces
                ids={previewIds ?? look.garmentIds}
                changedIds={
                  previewIds?.filter((id) => !look.garmentIds.includes(id)) ??
                  []
                }
                figure
                worn={worn}
                items={items}
                onOpen={onOpen}
                onSwap={isToday && !worn ? setSwapping : undefined}
              />
              {!!look.reasons.length && (
                <details className="outfit-reasons">
                  <summary>Warum diese Kombination?</summary>
                  <p>{look.reasons.join(' ')}</p>
                </details>
              )}
              {isToday && !worn && complete && (
                <DailyRefinement
                  key={`${day}:${outfitKey(look.garmentIds)}`}
                  items={items}
                  ids={look.garmentIds}
                  options={look.options}
                  preferences={state.preferences}
                  feedback={state.feedback}
                  outfits={state.outfits}
                  calendar={state.calendar}
                  day={day}
                  expectedEntry={entry?.updatedAt ?? null}
                  weather={
                    state.preferences.useWeather !== false && fresh
                      ? forecast
                      : undefined
                  }
                  disabled={busy}
                  onPreview={setPreviewIds}
                  notify={notify}
                />
              )}
              {isToday &&
                !worn &&
                look.garmentIds.some(
                  (id) => items.find((item) => item.id === id)?.inLaundry,
                ) && <p className="muted">Ein Teil liegt in der Wäsche.</p>}
              {!complete && (
                <p className="muted">
                  Die Angaben dieses Outfits haben sich geändert oder ein Stück
                  fehlt. Prüfe den Eintrag im Journal.
                </p>
              )}
              {day <= today &&
                (worn ? (
                  <div className="worn-line">
                    <span>
                      <Check size={18} strokeWidth={1.6} />
                      Im Journal vermerkt
                    </span>
                    {undo?.day === day && (
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true)
                          setError('')
                          try {
                            await undoWorn(undo)
                            setUndo(null)
                            notify('Zurückgenommen.')
                          } catch (error) {
                            setError(storageError(error))
                          } finally {
                            setBusy(false)
                          }
                        }}
                      >
                        Rückgängig
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    className="button primary daily-worn"
                    disabled={busy || !complete || !!previewIds}
                    onClick={async () => {
                      haptic('success')
                      setBusy(true)
                      setError('')
                      try {
                        const result = await markWorn(
                          look.garmentIds,
                          look.options,
                          day,
                          entry?.updatedAt ?? null,
                        )
                        setUndo(result.undo)
                        notify(
                          result.washed.length
                            ? `Als getragen vermerkt. ${result.washed.join(', ')} ${result.washed.length === 1 ? 'liegt' : 'liegen'} jetzt in der Wäsche.`
                            : 'Als getragen vermerkt.',
                        )
                      } catch (error) {
                        setError(storageError(error))
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    <Check size={18} strokeWidth={1.6} />
                    {isToday ? 'Heute getragen' : 'Als getragen bestätigen'}
                  </button>
                ))}
              {day <= today && complete && (
                <OutfitRating
                  key={feedbackKey(look.garmentIds, look.options.occasion)}
                  ids={look.garmentIds}
                  occasion={look.options.occasion}
                  label="Tageslook"
                  rating={ratingFor(
                    state.feedback,
                    look.garmentIds,
                    look.options.occasion,
                  )}
                  disabled={busy}
                  notify={notify}
                />
              )}
              {entry?.note && (
                <p className="calendar-note">
                  <span className="kicker">Notiz</span>
                  <span>{entry.note}</span>
                </p>
              )}
              {restoreLine}
              {entry && entry.status === 'planned' && (
                <button
                  className="text-button plan-remove"
                  disabled={busy}
                  onClick={async () => {
                    haptic()
                    setBusy(true)
                    setError('')
                    try {
                      await deleteCalendarEntry(entry.day, entry.updatedAt)
                      setRemoved(entry)
                    } catch (error) {
                      setError(storageError(error))
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <Trash2 size={16} />
                  Planung entfernen
                </button>
              )}
            </>
          ) : emptyDay ? (
            <div className="day-empty">
              <span className="day-empty-number" aria-hidden="true">
                {Number(day.slice(8))}
              </span>
              <h1>{past ? 'Nichts vermerkt' : 'Noch nichts geplant'}</h1>
              {restoreLine}
              <p className="muted">
                {entry
                  ? 'Das verknüpfte Outfit ist nicht mehr verfügbar.'
                  : past
                    ? 'Für diesen Tag gibt es keinen Eintrag. Nachträglich wird nichts erfunden.'
                    : 'Für diesen Tag gibt es noch keinen Eintrag.'}
              </p>
              {items.length > 0 && (
                <button
                  className="button primary"
                  onClick={() =>
                    state?.outfits.length ? editDay() : onOutfits()
                  }
                >
                  {!state?.outfits.length
                    ? 'Outfits zusammenstellen'
                    : entry
                      ? 'Tag bearbeiten'
                      : past
                        ? 'Getragenes Outfit eintragen'
                        : 'Outfit einplanen'}
                </button>
              )}
            </div>
          ) : isToday ? (
            !items.length && !entry ? (
              <StarterPicker onAdd={onAdd} notify={notify} />
            ) : (
              <div className="daily-look-empty">
                {!entry && (
                  <button className="button primary daily-add" onClick={onAdd}>
                    <Plus size={18} />
                    {items.length
                      ? 'Stück hinzufügen'
                      : 'Erstes Stück hinzufügen'}
                  </button>
                )}
                {(entry || items.length > 0) && (
                  <p>
                    {entry
                      ? 'Das verknüpfte Outfit ist nicht mehr verfügbar.'
                      : automatic?.missing}
                  </p>
                )}
              </div>
            )
          ) : null}
          {error && <ErrorMessage>{error}</ErrorMessage>}
        </section>
      </div>
      {/* The style check asks for effort, so it waits until the app has
          given something back: a worn or rated outfit. */}
      {isToday &&
        !!state &&
        (state.feedback.length > 0 ||
          state.calendar.some((entry) => entry.status === 'worn')) && (
          <StyleProfileCard items={items} notify={notify} invitation />
        )}
      {swapping && state && look && isToday && !worn && (
        <OutfitSwap
          items={items}
          ids={look.garmentIds}
          targetId={swapping}
          day={day}
          options={look.options}
          preferences={state.preferences}
          feedback={state.feedback}
          weather={
            state.preferences.useWeather !== false && fresh
              ? forecast
              : undefined
          }
          history={recentWear(state.calendar, state.outfits, day)}
          expectedEntry={entry?.updatedAt ?? null}
          onClose={() => setSwapping(null)}
          notify={notify}
        />
      )}
      {weatherOpen && (
        <Sheet title="Ort und Wetter" onClose={() => setWeatherOpen(false)}>
          <WeatherPanel notify={notify} onClose={() => setWeatherOpen(false)} />
        </Sheet>
      )}
      {editing && state && (
        <PlanEditor
          key={editing.day}
          day={editing.day}
          existing={editing.entry}
          outfits={state.outfits}
          defaultStatus={editing.day <= today ? 'worn' : 'planned'}
          onClose={() => setEditing(null)}
          notify={notify}
        />
      )}
    </>
  )
}
