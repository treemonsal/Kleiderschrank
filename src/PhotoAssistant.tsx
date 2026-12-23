import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, ArrowUpRight } from 'lucide-react'
import {
  readAIConnection,
  AI_CONNECTION_KEY,
  AI_CONNECTION_CHANGED,
  type PhotoAttributes,
  type PhotoTask,
} from './cloud-ai'
import { analyzeInto, PhotoRun } from './photo-run'
import { ErrorMessage, PhotoImage } from './ui'
import { AISettings } from './AISettings'

export function PhotoAssistant({
  photo,
  onAttributes,
  onChoose,
  onBusy,
  onRun,
  autoStart = false,
}: {
  photo: Blob
  onAttributes: (value: PhotoAttributes) => void
  onChoose: (value?: Blob) => void
  onBusy: (value: boolean) => void
  /** The analysis now running; saving the piece may keep it (photo-run.ts). */
  onRun?: (run: PhotoRun) => void
  /** New photos are analysed and cut out right away when the AI is enabled. */
  autoStart?: boolean
}) {
  const [connection, setConnection] = useState(readAIConnection)
  const [status, setStatus] = useState('')
  const [started, setStarted] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Blob>()
  const [applied, setApplied] = useState(false)
  const [retry, setRetry] = useState({ attributes: false, cutout: false })
  const [setup, setSetup] = useState(false)
  const section = useRef<HTMLElement>(null)
  const setupPanel = useRef<HTMLDivElement>(null)
  const setupButton = useRef<HTMLButtonElement>(null)
  const controller = useRef<PhotoRun | null>(null)
  const lastConnection = useRef(connection)
  const callbacks = useRef({ onAttributes, onChoose })
  callbacks.current = { onAttributes, onChoose }
  useEffect(() => {
    if (setup) setupPanel.current?.focus()
  }, [setup])
  useEffect(() => {
    const changed = (event: Event) => {
      if (
        event.type === 'storage' &&
        (event as StorageEvent).key !== null &&
        (event as StorageEvent).key !== AI_CONNECTION_KEY
      )
        return
      const next = readAIConnection()
      if (JSON.stringify(next) === JSON.stringify(lastConnection.current))
        return
      lastConnection.current = next
      controller.current?.abort()
      controller.current = null
      setConnection(next)
      setStatus('')
      setPreview(undefined)
      setRetry({ attributes: false, cutout: false })
      onBusy(false)
      setMessage(
        'Foto-Freigabe oder KI-Verbindung geändert. Starte die Analyse bei Bedarf erneut.',
      )
    }
    window.addEventListener('storage', changed)
    window.addEventListener(AI_CONNECTION_CHANGED, changed)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener(AI_CONNECTION_CHANGED, changed)
    }
  }, [onBusy])
  async function start(task: PhotoTask = 'all') {
    const allowed = readAIConnection()
    if (!allowed?.enabled) {
      setConnection(allowed)
      return
    }
    controller.current?.abort()
    const next = new PhotoRun(
      task === 'all' ? ['attributes', 'cutout'] : [task],
    )
    controller.current = next
    onRun?.(next)
    setStarted(true)
    setStatus(
      task === 'attributes'
        ? 'Angaben werden erkannt …'
        : task === 'cutout'
          ? 'Hintergrund wird entfernt …'
          : 'Foto wird analysiert und freigestellt …',
    )
    setError('')
    setMessage('')
    onBusy(true)
    // Until the piece is saved, results go into the open form; after that the
    // background takes over and follows the run itself (photo-queue.ts).
    next.follow(({ attributes, cutout }) => {
      if (controller.current !== next || next.signal.aborted) return
      if (attributes) callbacks.current.onAttributes(attributes)
      if (!cutout) return
      if (autoStart) {
        callbacks.current.onChoose(cutout)
        setApplied(true)
      } else setPreview(cutout)
    })
    const { warnings, error: problem } = await analyzeInto(next, photo, allowed)
    next.end()
    if (controller.current !== next) return
    controller.current = null
    setStatus('')
    onBusy(false)
    const timedOut = next.signal.reason === 'timeout'
    if (next.signal.aborted && !timedOut) return
    const { attributes, cutout } = next.parts
    setRetry((previous) => ({
      attributes: task === 'cutout' ? previous.attributes : !attributes,
      cutout: task === 'attributes' ? previous.cutout : !cutout,
    }))
    setMessage(
      [
        attributes &&
          'Angaben vorbereitet. Bitte kurz prüfen: Stil und Saison sind Schätzungen.',
        cutout &&
          (autoStart
            ? 'Hintergrund entfernt.'
            : 'Freistellung bereit. Prüfe sie und übernimm sie bei Bedarf.'),
        ...warnings,
      ]
        .filter(Boolean)
        .join(' '),
    )
    if (timedOut)
      setError(
        attributes || cutout
          ? 'Ein Schritt hat zu lange gebraucht. Das fertige Ergebnis ist übernommen; den Rest kannst du erneut versuchen.'
          : 'Der kostenlose Server hat zu lange gebraucht. Dein Foto ist erhalten; bitte erneut versuchen.',
      )
    else if (problem)
      setError(
        problem instanceof Error
          ? problem.message
          : 'Die Online-KI ist nicht erreichbar.',
      )
  }
  useEffect(() => {
    if (autoStart && readAIConnection()?.enabled) void start()
    return () => {
      // A saved piece keeps its running analysis; anything else stops.
      if (!controller.current?.kept) controller.current?.abort()
      controller.current = null
      onBusy(false)
    }
    // This component is remounted for each newly selected photo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <section
      ref={section}
      tabIndex={-1}
      className="photo-assistant"
      aria-label="Foto mit KI vorbereiten"
    >
      <div className="assistant-heading">
        <ArrowUpRight size={21} />
        <div>
          <h3>Foto mit KI vorbereiten</h3>
          <p>
            {connection?.enabled
              ? autoStart
                ? 'Läuft automatisch für neue Fotos.'
                : 'Angaben erkennen und Hintergrund entfernen.'
              : 'Noch nicht eingerichtet.'}
          </p>
        </div>
      </div>
      {(!connection?.enabled || setup) && (
        <>
          {!connection?.enabled && (
            <button
              ref={setupButton}
              className="button secondary full"
              type="button"
              aria-expanded={setup}
              onClick={() => setSetup((value) => !value)}
            >
              Kostenlose Foto-KI einrichten
            </button>
          )}
          {setup && (
            <div className="photo-ai-setup" ref={setupPanel} tabIndex={-1}>
              <AISettings
                onConnected={() => {
                  setSetup(false)
                  setConnection(readAIConnection())
                  section.current?.focus()
                  setMessage(
                    'Foto-KI verbunden. Du kannst die Analyse jetzt starten.',
                  )
                }}
              />
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setSetup(false)
                  setupButton.current?.focus()
                }}
              >
                {connection?.enabled
                  ? 'Einrichtung schliessen'
                  : 'Ohne KI weiter bearbeiten'}
              </button>
            </div>
          )}
        </>
      )}
      {connection?.enabled && (
        <>
          {status ? (
            <>
              <p role="status" className="ai-progress">
                <LoaderCircle className="spin" size={19} />
                {status}
              </p>
              {connection.mode !== 'community' && (
                <p className="muted">
                  Der Start und die Analyse können mehrere Minuten dauern.
                </p>
              )}
              <button
                className="button secondary full"
                type="button"
                onClick={() => {
                  controller.current?.abort()
                  setMessage('Analyse abgebrochen. Dein Foto ist erhalten.')
                }}
              >
                Analyse abbrechen
              </button>
            </>
          ) : (
            <button
              className={
                retry.attributes || retry.cutout
                  ? 'text-button'
                  : 'button secondary full'
              }
              type="button"
              onClick={() => void start()}
            >
              <ArrowUpRight size={18} />
              {retry.attributes || retry.cutout
                ? 'Beide Schritte erneut starten'
                : started
                  ? 'Foto erneut analysieren'
                  : 'Foto mit KI vorbereiten'}
            </button>
          )}
          {!status && (retry.attributes || retry.cutout) && (
            <div className="photo-retry-actions">
              {retry.attributes && (
                <button
                  type="button"
                  className="button secondary full"
                  onClick={() => void start('attributes')}
                >
                  Nur Angaben erneut erkennen
                </button>
              )}
              {retry.cutout && (
                <button
                  type="button"
                  className="button secondary full"
                  onClick={() => void start('cutout')}
                >
                  Nur Hintergrund erneut entfernen
                </button>
              )}
            </div>
          )}
          {message && (
            <p role="status" className="muted">
              {message}
            </p>
          )}
          {error && <ErrorMessage>{error}</ErrorMessage>}
          {/* A cutout already in use can be undone while the other step runs. */}
          {applied && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                callbacks.current.onChoose(undefined)
                setApplied(false)
                setMessage('Original wird verwendet.')
              }}
            >
              Original verwenden
            </button>
          )}
          {preview && (
            <div className="ai-cutout-review">
              <PhotoImage
                className="cutout-preview"
                photo={preview}
                alt="Online-KI: Freistellung prüfen"
              />
              <p className="muted">
                Prüfe, ob dein Stück vollständig ist. Erst mit «Freistellung
                übernehmen» ersetzt du die Vorschau; dein Original bleibt
                erhalten.
              </p>
              <div className="photo-actions">
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    callbacks.current.onChoose(preview)
                    setPreview(undefined)
                    setMessage(
                      'Freistellung übernommen. Dein Original bleibt erhalten.',
                    )
                  }}
                >
                  Freistellung übernehmen
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setPreview(undefined)
                    setMessage(
                      'Freistellung verworfen. Dein bisheriges Foto bleibt erhalten.',
                    )
                  }}
                >
                  Freistellung verwerfen
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
