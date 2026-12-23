import { Shuffle } from 'lucide-react'
import { DailyOutfit } from './DailyOutfit'
import { localDay, shiftDay } from './calendar'
import type { Garment } from './model'
import { useDaySwipe } from './useDaySwipe'
import { useClock } from './useWeather'
import { useViewState } from './view-memory'

export function Home({
  items,
  onAdd,
  onOpen,
  onOutfits,
  notify,
}: {
  items: Garment[]
  onAdd: () => void
  onOpen: (id: string) => void
  /** Opens the sheet with other outfits (suggest or build one). */
  onOutfits: () => void
  notify: (message: string) => void
}) {
  const today = localDay(new Date(useClock()))
  const [chosenDay, setChosenDay] = useViewState<string | null>(
    'home.day',
    null,
  )
  const day = chosenDay ?? today
  const selectDay = (next: string) => setChosenDay(next === today ? null : next)
  const swipe = useDaySwipe((offset) => {
    const next = shiftDay(day, offset)
    if (next) selectDay(next)
  }, day)
  return (
    <div className="view home-view">
      <div className="home-day-browser" {...swipe}>
        <DailyOutfit
          day={day}
          onSelectDay={selectDay}
          items={items}
          onOpen={onOpen}
          onOutfits={onOutfits}
          onAdd={onAdd}
          notify={notify}
        />
      </div>
      {/* Home shows today's outfit only; everything else waits in a sheet. */}
      {items.length > 0 && (
        <button
          className="button secondary full other-outfit"
          onClick={onOutfits}
        >
          <Shuffle size={17} />
          Anderes Outfit
        </button>
      )}
    </div>
  )
}
