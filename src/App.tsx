import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRegisterSW } from 'virtual:pwa-register/react'
import {
  ArrowRight,
  ChartPie,
  Check,
  ChevronLeft,
  CircleAlert,
  ImagePlus,
  LoaderCircle,
  Menu,
  MessageCircle,
  WifiOff,
  X,
} from 'lucide-react'
import { haptic } from './haptics'
import { db, toggleFavorite } from './db'
import type { Garment } from './model'
import { keepPhotoIdentity } from './photo-identity'
import { GarmentDetail } from './GarmentDetail'
import { Home } from './Home'
import { Profile } from './Profile'
import { useTapMotion } from './motion'
import { wearStats, type WearStats } from './wear-stats'
import { useSavedWeatherRefresh } from './useWeather'
import { useBackSwipe } from './useBackSwipe'
import { useImageDrop } from './useImageDrop'
import { ErrorMessage, Sheet } from './ui'
import { useStylistInbox } from './stylist-inbox'
import { useDriveSync, useGoogleSession } from './DriveSync'
import { usePhotoJobs } from './usePhotoJobs'
import { searchEndpoint } from './product-search'
import { AddSheet } from './AddSheet'
import { NameSheet } from './NameSheet'
import { AddIcon, HomeIcon, ProfileIcon } from './ProfileIcon'
import {
  restorePageScroll,
  scrollSectionIntoView,
  usePresetView,
} from './view-memory'

/** Home, the profile (wardrobe), and the journal and settings it opens. */
type View = 'home' | 'wardrobe' | 'journal' | 'settings'

// Rarely needed areas load on first use; the PWA still precaches every chunk.
const OutfitView = lazy(() =>
  import('./OutfitView').then((module) => ({ default: module.OutfitView })),
)
const BackupView = lazy(() =>
  import('./BackupView').then((module) => ({ default: module.BackupView })),
)
const Editor = lazy(() =>
  import('./Editor').then((module) => ({ default: module.Editor })),
)
const ProductSearch = lazy(() =>
  import('./ProductSearch').then((module) => ({
    default: module.ProductSearch,
  })),
)
const FittingRoom = lazy(() =>
  import('./FittingRoom').then((module) => ({ default: module.FittingRoom })),
)
const BatchImport = lazy(() =>
  import('./BatchImport').then((module) => ({ default: module.BatchImport })),
)
const JournalView = lazy(() =>
  import('./JournalView').then((module) => ({ default: module.JournalView })),
)
const StylistChat = lazy(() =>
  import('./StylistChat').then((module) => ({ default: module.StylistChat })),
)
function Loading() {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle className="spin" />
      <p>Wird geöffnet …</p>
    </div>
  )
}

export default function App() {
  const shownPhotos = useRef(
    new Map<string, Pick<Garment, 'photo' | 'cutout'>>(),
  )
  const wardrobe = useLiveQuery(
    async () => {
      try {
        const read = await db.garments.orderBy('updatedAt').reverse().toArray()
        const items = await keepPhotoIdentity(read, shownPhotos.current)
        shownPhotos.current = new Map(
          items.map((item) => [
            item.id,
            { photo: item.photo, cutout: item.cutout },
          ]),
        )
        return { items, failed: false }
      } catch {
        return { items: null, failed: true }
      }
    },
    [],
    null,
  )
  const items = wardrobe?.items
  const wearData = useLiveQuery(async () => {
    try {
      return {
        calendar: await db.calendar.toArray(),
        outfits: await db.outfits.toArray(),
      }
    } catch {
      return undefined
    }
  }, [])
  const wear = wearData
    ? wearStats(wearData.calendar, wearData.outfits)
    : new Map<string, WearStats>()
  const [view, setView] = useState<View>('home')
  const [chatOpen, setChatOpen] = useState(false)
  // Keep the chat mounted after first use so drafts and requests survive closing.
  const [chatLoaded, setChatLoaded] = useState(false)
  const inbox = useStylistInbox()
  const presetView = usePresetView()
  const tapMotion = useTapMotion()
  const [editor, setEditor] = useState<Garment | 'new' | null>(null)
  const [batch, setBatch] = useState<File[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [adding, setAdding] = useState(false)
  const [checking, setChecking] = useState(false)
  const [composing, setComposing] = useState(false)
  const [naming, setNaming] = useState(false)
  const google = useGoogleSession()
  const profile = useLiveQuery(async () => {
    const preferences = await db.preferences.get('personal')
    return { name: preferences?.displayName, avatar: preferences?.avatar }
  }, [])
  const profileName = profile?.name
  const displayName =
    profileName?.trim() || google?.email?.split('@')[0] || 'Profil'
  const profilePicture = profile?.avatar ?? google?.picture
  // Images dragged in from another window or pasted; key restarts handling.
  const [incoming, setIncoming] = useState<{ files: File[]; key: number }>()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toast, setToast] = useState<{
    message: string
    error?: boolean
  } | null>(null)
  const [offline, setOffline] = useState(!navigator.onLine)
  const photoJobs = usePhotoJobs(!offline)
  // Without a category yet (recognition is still busy) a piece stays out of
  // outfits: a shoe must never stand in for a top. If all are like that, they
  // stay in: every one still counts as a top, so no outfit can come of it, but
  // Home must not claim that the wardrobe is empty.
  const ready = useMemo(() => {
    const sorted = items?.filter((item) => !photoJobs.unsorted.has(item.id))
    return sorted?.length ? sorted : (items ?? [])
  }, [items, photoJobs])
  const [updateError, setUpdateError] = useState('')
  const scrollPositions = useRef<Partial<Record<View, number>>>({})
  const cancelScroll = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => cancelScroll.current?.(), [])
  useSavedWeatherRefresh(!offline)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError: () =>
      setUpdateError(
        'Offline-Vorbereitung fehlgeschlagen. Bitte lade die App online erneut, bevor du sie offline verwendest.',
      ),
  })
  const notify = useCallback((message: string) => setToast({ message }), [])
  useDriveSync(
    useCallback(
      (message: string, error?: boolean) => setToast({ message, error }),
      [],
    ),
  )
  const receiveFiles = useCallback((files: File[]) => {
    if (files.length > 1) return setBatch(files)
    setIncoming({ files, key: Date.now() })
    setEditor((open) => open ?? 'new')
  }, [])
  const dragging = useImageDrop(
    (files) => {
      const open = document.querySelector('dialog[open]')
      if (batch || (open && !editor))
        return setToast({
          message: 'Schliesse zuerst das offene Fenster.',
          error: true,
        })
      // An open editor decides itself what several photos mean for it.
      if (editor) setIncoming({ files, key: Date.now() })
      else receiveFiles(files)
    },
    (error) =>
      setToast({
        message:
          error instanceof Error
            ? error.message
            : 'Das Bild konnte nicht übernommen werden.',
        error: true,
      }),
  )
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    const online = () => setOffline(false)
    const offline = () => setOffline(true)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [])
  function navigate(next: View, after?: () => void) {
    const pushed = (v: View) => v === 'journal' || v === 'settings'
    // Commit before scroll/focus actions so they target the selected page.
    const go = () => {
      cancelScroll.current?.()
      scrollPositions.current[view] = window.scrollY
      // Tabs return to where they were; a page pushed from the profile opens
      // at its top.
      const top =
        next === view || pushed(next) ? 0 : (scrollPositions.current[next] ?? 0)
      flushSync(() => setView(next))
      if (next !== view)
        document.getElementById('main-content')?.focus({ preventScroll: true })
      cancelScroll.current = restorePageScroll(top)
      after?.()
    }
    // Journal and settings slide in from the right and back out, like an
    // iOS navigation stack; the tabs themselves switch at once, as on iOS.
    const slides =
      (view === 'wardrobe' && pushed(next)) ||
      (pushed(view) && next === 'wardrobe')
    const transition = (
      document as Document & {
        startViewTransition?: (update: () => void) => unknown
      }
    ).startViewTransition
    if (
      !slides ||
      !transition ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return go()
    // The page slides between header and tab bar, never over them.
    const { style } = document.documentElement
    const edge = (selector: string) =>
      document.querySelector(selector)?.getBoundingClientRect()
    style.setProperty('--page-top', `${edge('.app-header')?.bottom ?? 0}px`)
    style.setProperty(
      '--page-bottom',
      `${innerHeight - (edge('.bottom-nav')?.top ?? innerHeight)}px`,
    )
    transition.call(document, go)
  }
  useBackSwipe(view === 'journal' || view === 'settings', () => {
    haptic()
    navigate('wardrobe')
  })
  const selected = items?.find((i) => i.id === selectedId)
  useEffect(() => {
    if (items && selectedId && !items.some((item) => item.id === selectedId)) {
      setSelectedId(null)
      notify('Dieses Stück wurde inzwischen entfernt.')
    }
  }, [items, selectedId, notify])
  return (
    <div className="app-shell" onClickCapture={tapMotion}>
      <a className="skip-link" href="#main-content">
        Zum Inhalt
      </a>
      <header className="app-header">
        {view === 'wardrobe' ? (
          <h1 className="wordmark profile-name">{displayName}</h1>
        ) : view === 'journal' || view === 'settings' ? (
          <button
            className="back-button"
            aria-label="Zurück zum Profil"
            onClick={() => navigate('wardrobe')}
          >
            <ChevronLeft size={26} strokeWidth={2} />
            <span aria-hidden="true">Profil</span>
          </button>
        ) : (
          <button
            className="wordmark"
            aria-label="MyStyle Startseite"
            onClick={() => navigate('home')}
          >
            MyStyle
          </button>
        )}
        <div className="header-right">
          {view === 'wardrobe' ? (
            <button
              className="profile-button"
              aria-label="Journal"
              onClick={() => navigate('journal')}
            >
              <ChartPie size={21} strokeWidth={1.6} />
            </button>
          ) : (
            <button
              className="profile-button stylist-link"
              aria-label="Mit deinem Stylisten sprechen"
              aria-describedby={inbox.hasUnread ? 'stylist-notice' : undefined}
              disabled={!items || wardrobe?.failed || !!editor || !!selected}
              onClick={() => {
                setChatLoaded(true)
                setChatOpen(true)
              }}
            >
              <span className="stylist-glyph">
                <MessageCircle size={21} strokeWidth={1.5} />
                {inbox.hasUnread && (
                  <span className="inbox-dot" aria-hidden="true" />
                )}
              </span>
            </button>
          )}
          {inbox.hasUnread && view !== 'wardrobe' && (
            <span id="stylist-notice" className="sr-only">
              {inbox.newInterview
                ? 'Neue freiwillige Stilfrage'
                : 'Ungelesene Antwort deines Stylisten'}
            </span>
          )}
          {/* Settings belong to the profile, like in Fits. */}
          {view === 'wardrobe' && (
            <button
              className="profile-button"
              aria-label="Einstellungen öffnen"
              onClick={() => navigate('settings')}
            >
              <Menu size={21} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </header>
      {offline && (
        <p className="offline-banner" role="status">
          <WifiOff size={14} />
          Du bist offline. Dein Kleiderschrank bleibt bei dir.
        </p>
      )}
      {updateError && <ErrorMessage>{updateError}</ErrorMessage>}
      {needRefresh && !editor && !chatOpen && !selected && (
        <div className="update-banner" role="status">
          <span>Eine neue Version ist bereit.</span>
          <button
            onClick={() => {
              void updateServiceWorker(true).catch(() =>
                setUpdateError(
                  'Das Update konnte nicht geladen werden. Bitte versuche es online erneut.',
                ),
              )
            }}
          >
            Jetzt aktualisieren <ArrowRight size={14} />
          </button>
        </div>
      )}
      <main id="main-content" key={view} data-view={view} tabIndex={-1}>
        {wardrobe?.failed ? (
          <section
            className="storage-failure"
            aria-label="Speicher nicht erreichbar"
          >
            <h1>Dein Kleiderschrank lässt sich gerade nicht öffnen.</h1>
            <p role="alert">
              Der lokale Gerätespeicher ist nicht erreichbar. Prüfe, ob dein
              Browser Website-Speicherung erlaubt, und versuche es erneut. Die
              App hat nichts gelöscht.
            </p>
            <button
              className="button primary"
              disabled={!!editor}
              onClick={() => location.reload()}
            >
              Erneut laden
            </button>
            <p className="micro-copy">
              Lösche keine Website-Daten. Eine vorhandene Sicherung kannst du
              wiederherstellen, sobald der Speicher erreichbar ist.
            </p>
          </section>
        ) : items === null || items === undefined ? (
          <div className="loading-state" role="status">
            <LoaderCircle className="spin" />
            <p>Dein Kleiderschrank wird geöffnet …</p>
          </div>
        ) : view === 'home' ? (
          <Home
            items={ready}
            onAdd={() => setEditor('new')}
            onOpen={setSelectedId}
            onOutfits={() => setComposing(true)}
            notify={notify}
          />
        ) : view === 'wardrobe' ? (
          <Profile
            items={items}
            photos={photoJobs.states}
            wear={wear}
            name={displayName}
            picture={profilePicture}
            looks={wearData?.outfits.length ?? 0}
            wornDays={
              wearData?.calendar.filter((entry) => entry.status === 'worn')
                .length ?? 0
            }
            onOpen={(id) => {
              // Nobody could tell the category: straight to where it is set.
              const unclear =
                photoJobs.states.get(id) === 'check' &&
                items.find((item) => item.id === id)
              if (unclear) setEditor(unclear)
              else setSelectedId(id)
            }}
            onAdd={() => setAdding(true)}
            onEditName={() => setNaming(true)}
            onStyle={() =>
              navigate('settings', () => {
                cancelScroll.current = scrollSectionIntoView('style-profile')
              })
            }
            saved={
              <Suspense fallback={<Loading />}>
                <OutfitView
                  items={items}
                  mode="saved"
                  onAdd={() => setAdding(true)}
                  onToday={() => {
                    presetView('home.day', null)
                    navigate('home')
                  }}
                  notify={notify}
                />
              </Suspense>
            }
          />
        ) : view === 'journal' ? (
          <Suspense fallback={<Loading />}>
            <JournalView
              items={items}
              wear={wear}
              onOpen={setSelectedId}
              onLooks={() => navigate('home', () => setComposing(true))}
              onBackup={() =>
                navigate('settings', () => {
                  cancelScroll.current = scrollSectionIntoView('backup-section')
                })
              }
              notify={notify}
            />
          </Suspense>
        ) : (
          <Suspense fallback={<Loading />}>
            <BackupView items={items} notify={notify} />
          </Suspense>
        )}
      </main>
      <nav className="bottom-nav tab-bar" aria-label="Hauptnavigation">
        <button
          className={view === 'home' ? 'active' : ''}
          aria-current={view === 'home' ? 'page' : undefined}
          aria-label="Home"
          onClick={() => navigate('home')}
        >
          <HomeIcon filled={view === 'home'} />
          <span aria-hidden="true">Home</span>
        </button>
        <button
          className="nav-add"
          aria-label="Hinzufügen"
          aria-haspopup="dialog"
          onClick={() => setAdding(true)}
        >
          <AddIcon />
        </button>
        <button
          className={view !== 'home' ? 'active' : ''}
          aria-current={view === 'wardrobe' ? 'page' : undefined}
          aria-label="Profil"
          onClick={() => navigate('wardrobe')}
        >
          <ProfileIcon filled={view !== 'home'} />
          <span aria-hidden="true">Profil</span>
        </button>
      </nav>
      {composing && items && (
        <Sheet
          title="Anderes Outfit"
          className="compose-sheet"
          onClose={() => setComposing(false)}
        >
          <div id="more-looks">
            <Suspense fallback={<Loading />}>
              <OutfitView
                items={ready}
                mode="compose"
                onAdd={() => {
                  setComposing(false)
                  setAdding(true)
                }}
                onToday={() => {
                  setComposing(false)
                  presetView('home.day', null)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                notify={notify}
              />
            </Suspense>
          </div>
        </Sheet>
      )}
      {adding && (
        <AddSheet
          onClose={() => setAdding(false)}
          onFiles={(files) => {
            setAdding(false)
            receiveFiles(files)
          }}
          onSearch={
            searchEndpoint()
              ? () => {
                  setAdding(false)
                  setSearching(true)
                }
              : undefined
          }
          onManual={() => {
            setAdding(false)
            setEditor('new')
          }}
          onCheck={() => {
            setAdding(false)
            setChecking(true)
          }}
        />
      )}
      {naming && (
        <NameSheet
          current={profileName ?? ''}
          avatar={profile?.avatar}
          googlePicture={google?.picture}
          fallback={google?.email?.split('@')[0] ?? 'Profil'}
          onClose={() => setNaming(false)}
          notify={notify}
        />
      )}
      {checking && (
        <Suspense fallback={null}>
          <FittingRoom
            items={ready}
            onClose={() => setChecking(false)}
            onOpen={setSelectedId}
            onBought={() => {
              setChecking(false)
              if (view !== 'wardrobe') navigate('wardrobe')
              notify('Dein neues Stück liegt im Kleiderschrank.')
            }}
          />
        </Suspense>
      )}
      {selected && !editor && (
        <GarmentDetail
          key={selected.id}
          item={selected}
          items={ready}
          preparing={photoJobs.states.get(selected.id) === 'working'}
          wear={wear.get(selected.id)}
          onOpen={setSelectedId}
          onClose={() => setSelectedId(null)}
          onEdit={() => {
            setEditor(selected)
            setSelectedId(null)
          }}
          onFavorite={() => toggleFavorite(selected)}
          onDeleted={() => {
            setSelectedId(null)
            notify('Das Stück wurde endgültig gelöscht.')
          }}
          onArchived={(archived) => {
            setSelectedId(null)
            notify(
              archived
                ? 'Aussortiert. Du findest es im Profil hinter dem Kistensymbol.'
                : 'Zurück im Kleiderschrank.',
            )
          }}
        />
      )}
      {searching && (
        <Suspense fallback={null}>
          <ProductSearch
            onClose={() => setSearching(false)}
            onEdit={async (id) => {
              const piece = await db.garments.get(id)
              if (!piece) return
              setSearching(false)
              setEditor(piece)
            }}
            onUnclear={(file) => {
              setSearching(false)
              receiveFiles([file])
            }}
          />
        </Suspense>
      )}
      {editor && (
        <Suspense fallback={null}>
          <Editor
            key={editor === 'new' ? 'new' : editor.id}
            item={editor === 'new' ? undefined : editor}
            incoming={incoming}
            onClose={() => {
              setEditor(null)
              setIncoming(undefined)
            }}
            onSaved={() => {
              setEditor(null)
              setIncoming(undefined)
              // New pieces land where they are shown: in the wardrobe.
              if (editor === 'new' && view !== 'wardrobe') navigate('wardrobe')
              notify(
                editor === 'new'
                  ? 'Dein neues Stück liegt im Kleiderschrank.'
                  : 'Deine Änderungen sind gespeichert.',
              )
            }}
            onBatch={(files) => {
              setEditor(null)
              setIncoming(undefined)
              setBatch(files)
            }}
          />
        </Suspense>
      )}
      {batch && (
        <Suspense fallback={null}>
          <BatchImport
            files={batch}
            onClose={() => setBatch(null)}
            onSaved={(count) => {
              setBatch(null)
              if (view !== 'wardrobe') navigate('wardrobe')
              notify(
                count === 1
                  ? '1 Stück gespeichert.'
                  : `${count} Stücke gespeichert.`,
              )
            }}
          />
        </Suspense>
      )}
      {chatLoaded && (
        <Suspense fallback={null}>
          <StylistChat
            open={chatOpen}
            newInterview={inbox.newInterview}
            markReplyRead={inbox.markReply}
            markInterviewRead={inbox.markInterview}
            onClose={() => setChatOpen(false)}
            onOpen={setSelectedId}
            notify={notify}
          />
        </Suspense>
      )}
      {dragging && !editor && !batch && (
        <div className="drop-overlay" aria-hidden="true">
          <ImagePlus size={34} strokeWidth={1.3} />
          <span>Bild hier ablegen</span>
        </div>
      )}
      <div
        className="toast-region"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {toast && (
          <div className={`toast ${toast.error ? 'toast-error' : ''}`}>
            {toast.error ? <CircleAlert size={18} /> : <Check size={18} />}
            <span>{toast.message}</span>
            <button
              aria-label="Hinweis schliessen"
              onClick={() => setToast(null)}
            >
              <X size={17} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
