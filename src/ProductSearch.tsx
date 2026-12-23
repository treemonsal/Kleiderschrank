import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, LoaderCircle, Plus, Search } from 'lucide-react'
import { readAIConnection } from './cloud-ai'
import { db, saveGarment, storageError, undoAddedGarment } from './db'
import { haptic } from './haptics'
import { packshotCutout } from './packshot-cutout'
import { preparePhoto } from './photos'
import { readPhotoPixels } from './photo-color'
import { photoJobSettled, stopPhotoJob } from './photo-queue'
import {
  POPULAR_SEARCHES,
  SearchError,
  cleanTitle,
  colorFromText,
  cutoutColor,
  dominantColor,
  fetchProductImage,
  guessBrand,
  guessCategory,
  packshotsFirst,
  searchProducts,
  type ProductResult,
} from './product-search'
import { ErrorMessage, Sheet } from './ui'

/** 'cutting': already in the wardrobe, the free AI is cutting it out. */
type Status = 'adding' | 'cutting' | 'later' | 'added' | 'kept'
/** What was added, to check it at a glance, change it or take it back. */
interface Added {
  id: string
  category: string
  color: string
}

/** Search the web for a piece and put it into the wardrobe with one tap. */
export function ProductSearch({
  onClose,
  onUnclear,
  onEdit,
}: {
  onClose: () => void
  /** Opens the editor for a piece just added. */
  onEdit: (id: string) => void
  /** No category could be read from the title: the editor takes over. */
  onUnclear: (file: File, name: string) => void
}) {
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState('')
  const [results, setResults] = useState<ProductResult[]>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<Record<string, Status>>({})
  const [added, setAdded] = useState<Record<string, Added>>({})
  const work = useRef(new AbortController())
  useEffect(() => {
    const controller = work.current
    return () => controller.abort()
  }, [])

  async function run(text: string) {
    const value = text.trim()
    if (value.length < 2) return
    setQuery(value)
    setLoading(true)
    setError('')
    try {
      const { signal } = work.current
      setResults(
        await packshotsFirst(await searchProducts(value, signal), signal),
      )
      setSearched(value)
    } catch (caught) {
      if (work.current.signal.aborted) return
      setError(
        caught instanceof SearchError
          ? caught.message
          : 'Die Suche hat nicht geklappt. Versuche es nochmals.',
      )
    } finally {
      if (!work.current.signal.aborted) setLoading(false)
    }
  }

  async function add(result: ProductResult) {
    haptic()
    setStatus((current) => ({ ...current, [result.image]: 'adding' }))
    setError('')
    const signal = work.current.signal
    try {
      const blob = await fetchProductImage(result.image, signal).catch(() =>
        fetchProductImage(result.thumbnail, signal),
      )
      const name = cleanTitle(result.title, searched)
      const file = new File([blob], 'produkt', { type: blob.type })
      const category = guessCategory(result.title, searched)
      if (!category) {
        onUnclear(file, name)
        return
      }
      const photo = await preparePhoto(file)
      // Words beat pixels: "Schwarze Hose" is black even if the photo shows
      // a model in front of a brown wall.
      const named = colorFromText(result.title) || colorFromText(searched)
      // Most shop photos have a plain background: cut out here, without AI.
      const cutout = await packshotCutout(file)
      const color =
        named ||
        (cutout && cutoutColor(await readPhotoPixels(cutout))) ||
        dominantColor(await readPhotoPixels(photo))
      const cutting = !cutout && !!readAIConnection()?.enabled
      const id = await saveGarment(
        {
          name,
          category,
          color,
          brand: guessBrand(result.title),
          seasons: [],
          styles: [],
          notes: '',
          favorite: false,
          photo,
          ...(cutout ? { cutout } : {}),
        },
        undefined,
        db,
        // Like a photo of your own: with the free AI on, the piece is cut
        // out in the background, whether this sheet stays open or not.
        // Without a named colour the cut-out decides: only the piece itself
        // votes, not its background.
        cutting
          ? {
              steps: ['cutout'],
              open: named ? [] : ['color'],
              colorFromCutout: !named,
            }
          : undefined,
      )
      setAdded((current) => ({
        ...current,
        [result.image]: { id, category, color },
      }))
      if (cutting) {
        setStatus((current) => ({ ...current, [result.image]: 'cutting' }))
        await photoJobSettled(id)
        const piece = await db.garments.get(id)
        // Taken back meanwhile, or the sheet is closed.
        if (!piece || signal.aborted) return
        setAdded((current) =>
          current[result.image]?.id === id
            ? {
                ...current,
                [result.image]: {
                  id,
                  category: piece.category,
                  color: piece.color,
                },
              }
            : current,
        )
        const later = !piece.cutout && (await db.photoJobs.get(id))
        setStatus((current) => ({
          ...current,
          [result.image]: piece.cutout ? 'added' : later ? 'later' : 'kept',
        }))
        return
      }
      if (!signal.aborted)
        setStatus((current) => ({ ...current, [result.image]: 'added' }))
    } catch (caught) {
      if (signal.aborted) return
      setStatus(({ [result.image]: _dropped, ...rest }) => rest)
      setError(
        caught instanceof SearchError ? caught.message : storageError(caught),
      )
    }
  }

  async function undo(result: ProductResult) {
    const piece = added[result.image]
    if (!piece) return
    haptic()
    setError('')
    try {
      await undoAddedGarment(piece.id)
      stopPhotoJob(piece.id)
      setAdded(({ [result.image]: _gone, ...rest }) => rest)
      setStatus(({ [result.image]: _gone, ...rest }) => rest)
    } catch (caught) {
      setError(storageError(caught))
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(query)
  }

  return (
    <Sheet title="Kleidung suchen" className="product-search" onClose={onClose}>
      <form className="product-search-form" role="search" onSubmit={submit}>
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Kleidung suchen"
          placeholder="z. B. Levi's 501 schwarz"
          value={query}
          maxLength={80}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          className="icon-button"
          aria-label="Suchen"
          disabled={loading || query.trim().length < 2}
        >
          {loading ? (
            <LoaderCircle className="spin" size={18} />
          ) : (
            <Search size={18} />
          )}
        </button>
      </form>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {!results && !loading && (
        <section aria-label="Beliebt">
          <h3 className="product-search-heading">Beliebt</h3>
          <div className="text-tabs product-popular">
            {POPULAR_SEARCHES.map((term) => (
              <button key={term} onClick={() => void run(term)}>
                {term}
              </button>
            ))}
          </div>
        </section>
      )}
      {results && !results.length && !loading && (
        <p className="muted">Nichts gefunden. Versuche andere Wörter.</p>
      )}
      {!!results?.length && (
        <ul className="product-results" aria-label="Suchergebnisse">
          {results.map((result) => {
            const name = cleanTitle(result.title, searched)
            const state = status[result.image]
            const inside = !!state && state !== 'adding'
            return (
              <li key={result.image}>
                <img
                  src={result.thumbnail}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
                <span className="product-name">{name}</span>
                <span className="product-source">{result.source}</span>
                <button
                  className={`button ${inside ? 'secondary' : 'primary'}`}
                  aria-label={
                    inside
                      ? `${name} liegt im Kleiderschrank`
                      : `${name} in den Kleiderschrank`
                  }
                  disabled={!!state}
                  onClick={() => void add(result)}
                >
                  {state === 'adding' || state === 'cutting' ? (
                    <LoaderCircle className="spin" size={16} />
                  ) : inside ? (
                    <Check size={16} />
                  ) : (
                    <Plus size={16} />
                  )}
                  {state === 'cutting'
                    ? 'Freistellen'
                    : inside
                      ? 'Drin'
                      : 'Hinzufügen'}
                </button>
                {(state === 'kept' || state === 'later') && (
                  <span className="product-source" role="status">
                    {state === 'kept'
                      ? 'Freistellen hat nicht geklappt, das Shopfoto bleibt.'
                      : 'Wird später freigestellt.'}
                  </span>
                )}
                {added[result.image] && state !== 'adding' && (
                  <span className="product-added">
                    <span>
                      {added[result.image].category}
                      {added[result.image].color &&
                        ` · ${added[result.image].color}`}
                    </span>
                    <button
                      className="text-button"
                      aria-label={`${name}: Angaben ändern`}
                      onClick={() => onEdit(added[result.image].id)}
                    >
                      Ändern
                    </button>
                    <button
                      className="text-button"
                      aria-label={`${name}: Hinzufügen rückgängig`}
                      onClick={() => void undo(result)}
                    >
                      Rückgängig
                    </button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="micro-copy product-search-note">
        Suche über Google (SerpApi). Bilder nur für deinen privaten
        Kleiderschrank.
      </p>
    </Sheet>
  )
}
