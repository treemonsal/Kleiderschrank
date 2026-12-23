import { useState } from 'react'
import { Archive, ArrowRight, Heart, Plus } from 'lucide-react'
import { setLaundry, storageError, toggleFavorite } from './db'
import { haptic } from './haptics'
import { Knopf } from './Knopf'
import { CATEGORIES, filterGarments, type Garment } from './model'
import { LaundryIcon } from './motion'
import type { PhotoState } from './photo-plan'
import { ErrorMessage, GarmentCard, Sheet } from './ui'
import { useViewState } from './view-memory'
import type { WearStats } from './wear-stats'

export function Wardrobe({
  items,
  photos,
  wear,
  onAdd,
  onOpen,
}: {
  items: Garment[]
  photos: Map<string, PhotoState>
  wear: Map<string, WearStats>
  onAdd: () => void
  onOpen: (id: string) => void
}) {
  const [category, setCategory] = useViewState('wardrobe.category', 'Alle')
  const [favorites, setFavorites] = useViewState('wardrobe.favorites', false)
  const [laundryOnly, setLaundryOnly] = useViewState('wardrobe.laundry', false)
  const [archiveOnly, setArchiveOnly] = useViewState('wardrobe.archive', false)
  const [menu, setMenu] = useState<Garment | null>(null)
  const [menuError, setMenuError] = useState('')
  // Sorted-out pieces have their own list; everything else shows the rest.
  const active = items.filter((item) => !item.archivedAt)
  const archived = items.filter((item) => item.archivedAt)
  const showArchive = archiveOnly && archived.length > 0
  const base = showArchive ? archived : active
  const filtered = filterGarments(base, '', category, favorites)
    .filter((item) => !laundryOnly || item.inLaundry)
    .sort((a, b) =>
      showArchive
        ? (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '')
        : b.createdAt.localeCompare(a.createdAt),
    )
  const hasFilters =
    category !== 'Alle' || favorites || laundryOnly || showArchive
  return (
    <div className="wardrobe-view">
      {/* Filters only once there is something to filter. */}
      {items.length > 0 && (
        <div className="wardrobe-filter-bar">
          <div
            className="category-tabs text-tabs"
            role="group"
            aria-label="Kategorie filtern"
          >
            {['Alle', ...CATEGORIES]
              .filter(
                (c) =>
                  c === 'Alle' ||
                  c === category ||
                  base.some((item) => item.category === c),
              )
              .map((c) => (
                <button
                  key={c}
                  className={category === c ? 'active' : ''}
                  aria-label={c}
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                >
                  {c}{' '}
                  <small>
                    {c === 'Alle'
                      ? base.length
                      : base.filter((item) => item.category === c).length}
                  </small>
                </button>
              ))}
          </div>
          <div className="filter-chips" role="group" aria-label="Filter">
            <button
              className={`chip ${favorites ? 'active' : ''}`}
              data-motion="heart"
              aria-label="Nur Favoriten"
              aria-pressed={favorites}
              onClick={() => setFavorites(!favorites)}
            >
              <Heart
                size={17}
                strokeWidth={1.7}
                fill={favorites ? 'currentColor' : 'none'}
              />
            </button>
            <button
              className={`chip ${laundryOnly ? 'active' : ''}`}
              data-motion="laundry"
              aria-label="Nur Wäsche"
              aria-pressed={laundryOnly}
              onClick={() => setLaundryOnly(!laundryOnly)}
            >
              <LaundryIcon size={18} />
            </button>
            {archived.length > 0 && (
              <button
                className={`chip ${showArchive ? 'active' : ''}`}
                aria-label="Nur aussortierte Stücke"
                aria-pressed={showArchive}
                onClick={() => setArchiveOnly(!showArchive)}
              >
                <Archive size={17} strokeWidth={1.7} />
              </button>
            )}
          </div>
        </div>
      )}
      {filtered.length ? (
        <div className="garment-grid">
          {filtered.map((item) => (
            <GarmentCard
              key={item.id}
              item={item}
              photo={photos.get(item.id)}
              worn={wear.get(item.id)?.count ?? 0}
              onOpen={() => onOpen(item.id)}
              onMenu={() => {
                haptic()
                setMenuError('')
                setMenu(item)
              }}
            />
          ))}
        </div>
      ) : (
        <div className="closet-empty">
          <Knopf mood={hasFilters ? 'calm' : 'happy'} size={112} />
          <h2>{hasFilters ? 'Hier liegt gerade nichts.' : 'Noch leer'}</h2>
          {!hasFilters && (
            <button className="button primary" onClick={onAdd}>
              <Plus size={18} /> Stück hinzufügen
            </button>
          )}
        </div>
      )}
      {menu && (
        <Sheet
          title={menu.name}
          className="piece-menu"
          onClose={() => setMenu(null)}
        >
          <div className="add-options">
            {(
              [
                [
                  menu.favorite ? 'Favorit entfernen' : 'Als Favorit markieren',
                  <Heart
                    key="h"
                    size={22}
                    strokeWidth={1.6}
                    fill={menu.favorite ? 'currentColor' : 'none'}
                  />,
                  () => toggleFavorite(menu),
                ],
                ...(menu.archivedAt
                  ? []
                  : [
                      [
                        menu.inLaundry
                          ? 'Aus der Wäsche nehmen'
                          : 'In die Wäsche legen',
                        <LaundryIcon key="l" size={22} />,
                        () => setLaundry(menu.id, !menu.inLaundry),
                      ] as const,
                    ]),
              ] as const
            ).map(([label, icon, run]) => (
              <button
                key={label}
                className="add-option"
                onClick={async () => {
                  haptic()
                  try {
                    await run()
                    setMenu(null)
                  } catch (caught) {
                    setMenuError(storageError(caught))
                  }
                }}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
            <button
              className="add-option"
              onClick={() => {
                const id = menu.id
                setMenu(null)
                onOpen(id)
              }}
            >
              <ArrowRight size={22} strokeWidth={1.6} />
              <span>Öffnen</span>
            </button>
          </div>
          {menuError && <ErrorMessage>{menuError}</ErrorMessage>}
        </Sheet>
      )}
    </div>
  )
}
