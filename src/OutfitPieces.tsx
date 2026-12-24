import { RefreshCw } from 'lucide-react'
import { SINGULAR, type Garment } from './model'
import { GarmentPicture } from './ui'
import { figureOrder } from './swatch'

export function OutfitPieces({
  ids,
  items,
  onOpen,
  onSwap,
  figure = false,
  changedIds = [],
  worn = false,
}: {
  ids: string[]
  items: Garment[]
  onSwap?: (id: string) => void
  /** Without it the pieces are only shown. */
  onOpen?: (id: string) => void
  /** Lay the look out as one large plate: lead piece plus smaller tiles. */
  figure?: boolean
  /** Pieces a refinement preview would add; marked „neu“ on the plate. */
  changedIds?: string[]
  /** Worn looks hide laundry badges: the pieces went there afterwards. */
  worn?: boolean
}) {
  const found = ids.flatMap((id) => items.find((item) => item.id === id) ?? [])
  const piece = (item: Garment, wide = false) => {
    const changed = figure && changedIds.includes(item.id)
    const content = (
      <>
        <GarmentPicture item={item} />
        {figure ? (
          <span className="figure-caption">
            <small>{SINGULAR[item.category]}</small>
            <span>{item.name}</span>
          </span>
        ) : (
          <span>{item.name}</span>
        )}
        {item.inLaundry && !(figure && worn) && (
          <span className="laundry-badge">In der Wäsche</span>
        )}
        {changed && <span className="new-badge">neu</span>}
      </>
    )
    return (
      <div
        className={
          figure
            ? `figure-tile${changed ? ' is-new' : ''}${wide ? ' is-wide' : ''}`
            : 'outfit-piece-slot'
        }
        key={item.id}
      >
        {onOpen ? (
          <button
            className="outfit-piece"
            aria-label={`${item.name} öffnen`}
            onClick={() => onOpen(item.id)}
          >
            {content}
          </button>
        ) : (
          <div className="outfit-piece">{content}</div>
        )}
        {onSwap && !(figure && changedIds.length > 0) && (
          <button
            className="piece-swap"
            data-motion="turn"
            aria-label={`${item.name} austauschen`}
            onClick={() => onSwap(item.id)}
          >
            {figure ? (
              <RefreshCw size={15} strokeWidth={1.6} />
            ) : (
              <RefreshCw size={16} />
            )}
          </button>
        )}
      </div>
    )
  }
  if (!figure)
    return (
      <div className="outfit-pieces">{found.map((item) => piece(item))}</div>
    )
  const ordered = figureOrder(found)
  // Several accessories get their own row of small tiles below the plate,
  // so the clothes keep their size; a single one stays on the plate.
  const extras = ordered.filter((item) => item.category === 'Accessoires')
  const small = extras.length > 1
  const pieces = small
    ? ordered.filter((item) => item.category !== 'Accessoires')
    : ordered
  // An even count from four on leaves the last piece alone in its row.
  const lonely = pieces.length >= 4 && pieces.length % 2 === 0
  return (
    <figure className="figure-plate-wrap">
      <div className={`figure-plate pieces-${pieces.length}`}>
        {pieces.map((item, index) =>
          piece(item, lonely && index === pieces.length - 1),
        )}
      </div>
      {small && (
        <div className="figure-accessories">
          {extras.map((item) => piece(item))}
        </div>
      )}
    </figure>
  )
}
