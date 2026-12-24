import { useLiveQuery } from 'dexie-react-hooks'
import { db, readPreferences } from './db'
import type { Garment } from './model'
import { outfitsWith } from './pairing'
import { GarmentPicture } from './ui'

/**
 * „Passt gut zu“: up to three real pieces taken from complete looks built
 * around this one. Nothing is shown when no complete look exists.
 */
export function PairingSuggestions({
  item,
  items,
  onOpen,
}: {
  item: Garment
  items: Garment[]
  onOpen: (id: string) => void
}) {
  const state = useLiveQuery(async () => ({
    preferences: await readPreferences(),
    feedback: await db.feedback.toArray(),
  }))
  if (!state) return null
  const ids = [
    ...new Set(
      outfitsWith(item.id, items, state.preferences, state.feedback).flatMap(
        (look) => look.garmentIds.filter((id) => id !== item.id),
      ),
    ),
  ].slice(0, 3)
  const pieces = ids.flatMap(
    (id) => items.find((piece) => piece.id === id) ?? [],
  )
  return <PieceRow title="Passt gut zu" pieces={pieces} onOpen={onOpen} />
}

/** A short titled row of pieces; tapping one opens it. */
export function PieceRow({
  title,
  pieces,
  onOpen,
}: {
  title: string
  pieces: Garment[]
  onOpen: (id: string) => void
}) {
  if (!pieces.length) return null
  return (
    <section className="detail-pairs" aria-label={title}>
      <p>{title}</p>
      <div>
        {pieces.map((piece) => (
          <button
            key={piece.id}
            className="detail-pair"
            aria-label={`${piece.name} öffnen`}
            onClick={() => onOpen(piece.id)}
          >
            <GarmentPicture item={piece} />
            <span>{piece.name}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
