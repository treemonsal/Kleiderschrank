import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Knopf } from './Knopf'
import { cutOutOldPhotos } from './old-photos'
import { startPhotoQueue } from './photo-queue'
import { ViewMemoryProvider } from './view-memory'
import './styles.css'
import './journal.css'
import './theme.css'
import './knopf.css'

class StorageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    /* Never log private wardrobe data. */
  }
  render() {
    if (this.state.failed)
      return (
        <div className="fatal-error">
          <Knopf mood="sad" size={112} />
          <h1>MyStyle konnte nicht starten.</h1>
          <p>
            Lade die Seite erneut. Falls das Problem bleibt, prüfe, ob dein
            Browser lokale Speicherung (IndexedDB) erlaubt.
          </p>
          <p>
            Bitte lösche keine Website-Daten, wenn du deinen Kleiderschrank noch
            nicht gesichert hast.
          </p>
          <button className="button primary" onClick={() => location.reload()}>
            Erneut versuchen
          </button>
        </div>
      )
    return this.props.children
  }
}

// iOS Safari shows :active press feedback only once a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true })
// Bars turn into material once content scrolls beneath them.
const markScrolled = () =>
  document.documentElement.toggleAttribute('data-scrolled', scrollY > 2)
addEventListener('scroll', markScrolled, { passive: true })
markScrolled()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StorageBoundary>
      <ViewMemoryProvider>
        <App />
      </ViewMemoryProvider>
    </StorageBoundary>
  </StrictMode>,
)
// Pieces saved while the free AI was still busy: goes on with the open ones.
startPhotoQueue()
// Once the first screen stands: white boxes of pieces from older versions.
setTimeout(() => void cutOutOldPhotos().catch(() => {}), 2_000)
