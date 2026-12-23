import { test, expect, type Page } from './fixtures'
import { readFile } from 'node:fs/promises'

const V = 'https://prithivmlmods-qwen3-vl-outpost.hf.space'
const B = 'https://zhengpeng7-birefnet-demo.hf.space'

/** Both services answer only once `release` is called. */
async function slowServices(page: Page) {
  const png = await readFile('public/icon-192.png')
  let release!: () => void
  const free = new Promise<void>((resolve) => (release = resolve))
  const calls = { attributes: 0, cutout: 0 }
  await page.addInitScript((url) => {
    if (!localStorage.getItem('mystyle-photo-ai'))
      localStorage.setItem(
        'mystyle-photo-ai',
        JSON.stringify({ mode: 'community', url, code: '', enabled: true }),
      )
  }, V)
  const event = (value: unknown) => ({
    contentType: 'text/event-stream',
    body: `event: complete\ndata: ${JSON.stringify(value)}\n\n`,
  })
  await page.route('https://*.hf.space/**', async (route) => {
    const url = route.request().url()
    const respond = (response: Parameters<typeof route.fulfill>[0]) =>
      route.fulfill(response).catch(() => {})
    if (url === V + '/gradio_api/call/run_router') {
      calls.attributes++
      return respond({ json: { event_id: 'a'.repeat(32) } })
    }
    if (url === B + '/gradio_api/upload') {
      calls.cutout++
      return respond({ json: ['/tmp/gradio/test/garment.jpg'] })
    }
    if (url === B + '/gradio_api/call/image')
      return respond({ json: { event_id: 'b'.repeat(32) } })
    if (url === `${B}/gradio_api/file=/tmp/gradio/cutout.png`)
      return respond({ contentType: 'image/png', body: png })
    await free
    if (url.startsWith(V))
      return respond(
        event([
          JSON.stringify({
            name: 'Dunkle Jeans',
            category: 'Hosen',
            color: 'Blau',
            brand: '',
            seasons: [],
            styles: ['Casual'],
            notes: '',
          }),
        ]),
      )
    return respond(
      event([[null, { url: `${B}/gradio_api/file=/tmp/gradio/cutout.png` }]]),
    )
  })
  return { release: () => release(), calls }
}
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ name: string; category: string; cutout: boolean }[]>(
        (resolve) => {
          const open = indexedDB.open('mystyle-private-wardrobe')
          open.onsuccess = () => {
            const request = open.result
              .transaction('garments')
              .objectStore('garments')
              .getAll()
            request.onsuccess = () => {
              resolve(
                request.result.map((item) => ({
                  name: item.name,
                  category: item.category,
                  cutout: !!item.cutout,
                })),
              )
              open.result.close()
            }
          }
        },
      ),
  )
const addPhotos = async (page: Page, count = 1) => {
  const buffer = await readFile('public/icon-192.png')
  await page.getByRole('button', { name: 'Erstes Stück hinzufügen' }).click()
  await page.getByLabel('Foto aus Mediathek').setInputFiles(
    Array.from({ length: count }, (_, index) => ({
      name: `${index}.png`,
      mimeType: 'image/png',
      buffer,
    })),
  )
}
const save = (page: Page) =>
  page.getByRole('button', { name: 'In den Kleiderschrank legen' })

test.use({ serviceWorkers: 'block' })

test('Sofort speichern: die laufende Analyse füllt nach, ohne Eingaben zu überschreiben', async ({
  page,
}) => {
  const { release, calls } = await slowServices(page)
  await page.goto('/')
  await addPhotos(page)
  await expect(save(page)).toBeInViewport()
  await page.getByRole('dialog').getByLabel('Name').fill('Meine Lieblingshose')
  await save(page).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('img', { name: 'Wird vorbereitet' }),
  ).toBeVisible()
  release()
  await expect
    .poll(() => stored(page))
    .toEqual([{ name: 'Meine Lieblingshose', category: 'Hosen', cutout: true }])
  await expect(page.locator('.photo-badge')).toHaveCount(0)
  // The running requests were taken over, not sent twice.
  expect(calls).toEqual({ attributes: 1, cutout: 1 })
})

test('App geschlossen: beim nächsten Start geht es mit dem offenen Stück weiter', async ({
  page,
}) => {
  const { release } = await slowServices(page)
  await page.goto('/')
  await addPhotos(page)
  await save(page).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await stored(page)).toEqual([
    { name: 'Oberteil', category: 'Oberteile', cutout: false },
  ])
  await page.reload()
  release()
  await expect
    .poll(() => stored(page), { timeout: 15000 })
    .toEqual([{ name: 'Dunkle Jeans', category: 'Hosen', cutout: true }])
})

test('Stapel sofort speichern, danach die KI ausschalten: nichts geht verloren und nichts wird mehr gesendet', async ({
  page,
}) => {
  const { release, calls } = await slowServices(page)
  await page.goto('/')
  await addPhotos(page, 3)
  await page.getByRole('button', { name: 'Alle speichern (3)' }).click()
  await expect(page.locator('.garment-card')).toHaveCount(3)
  await expect(page.locator('.photo-badge.working')).toHaveCount(3)
  // One photo per service at a time.
  expect(calls).toEqual({ attributes: 1, cutout: 1 })
  await page.evaluate(() => {
    const key = 'mystyle-photo-ai'
    const value = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...value, enabled: false }))
    window.dispatchEvent(new StorageEvent('storage', { key }))
  })
  await expect(page.getByRole('img', { name: 'Kategorie prüfen' })).toHaveCount(
    3,
  )
  release()
  await page.waitForTimeout(500)
  expect(calls).toEqual({ attributes: 1, cutout: 1 })
  expect((await stored(page)).every((item) => !item.cutout)).toBe(true)
  // Tapping such a piece leads straight to its category; saving confirms it.
  await page.locator('.garment-open').first().click()
  await expect(page.getByRole('dialog').getByLabel('Kategorie')).toBeVisible()
  await page.getByRole('button', { name: 'Änderungen speichern' }).click()
  await expect(page.locator('.photo-badge.check')).toHaveCount(2)
})

test('Speichern und nächstes Foto: ein Tipp führt direkt zurück zur Kamera', async ({
  page,
}) => {
  const { release } = await slowServices(page)
  await page.goto('/')
  await addPhotos(page)
  const next = page.getByRole('button', {
    name: 'Speichern und nächstes Foto aufnehmen',
  })
  const box = (await next.boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  const camera = page.waitForEvent('filechooser')
  await next.click()
  await (await camera).setFiles('public/icon-512.png')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('1 gespeichert')).toBeVisible()
  await expect(
    dialog.getByAltText('Vorschau des Kleidungsstücks'),
  ).toBeVisible()
  await dialog.getByLabel('Name').fill('Zweites Stück')
  // Leaving the camera without a photo: that was the last piece.
  const again = page.waitForEvent('filechooser')
  await next.click()
  await again
  await dialog
    .getByLabel('Foto für das nächste Stück')
    .dispatchEvent('cancel', { bubbles: true })
  await expect(dialog).toHaveCount(0)
  release()
  await expect
    .poll(async () => (await stored(page)).map((item) => item.name).sort(), {
      timeout: 15000,
    })
    .toEqual(['Dunkle Jeans', 'Zweites Stück'])
})

test('Zuerst benennen, dann fotografieren: der eigene Name bleibt', async ({
  page,
}) => {
  const { release } = await slowServices(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Erstes Stück hinzufügen' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('Omas Hose')
  await dialog
    .getByLabel('Foto aus Mediathek')
    .setInputFiles('public/icon-192.png')
  release()
  await expect(dialog.getByText('Hintergrund entfernt.')).toBeVisible()
  await expect(dialog.getByLabel('Kategorie')).toHaveValue('Hosen')
  await expect(dialog.getByLabel('Name')).toHaveValue('Omas Hose')
})

test('Ein getippter und wieder gelöschter Name lässt der KI den Vortritt', async ({
  page,
}) => {
  const { release } = await slowServices(page)
  await page.goto('/')
  await addPhotos(page)
  const name = page.getByRole('dialog').getByLabel('Name')
  await name.fill('Omas Hose')
  await name.fill('')
  release()
  await expect(name).toHaveValue('Dunkle Jeans')
})

test('Mehr als 30 Fotos: der Rest wird genannt, und nach dem Überspringen geht keines mehr zur KI', async ({
  page,
}) => {
  const { release, calls } = await slowServices(page)
  // The sixth photo takes its time, so the ones after it are not ready yet.
  let decode!: () => void
  const decoded = new Promise<void>((resolve) => (decode = resolve))
  await page.route('**/slow-photo.png', async (route) => {
    await decoded
    await route.fulfill({ path: 'public/icon-192.png' })
  })
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (source) =>
      source instanceof File && source.name === '5.png'
        ? `${location.origin}/slow-photo.png`
        : create(source)
  })
  await page.goto('/')
  await addPhotos(page, 33)
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByText(
      'Auf einmal gehen 30 Fotos. Die übrigen 3 fügst du danach hinzu.',
    ),
  ).toBeVisible()
  await expect(dialog.locator('.batch-thumb img')).toHaveCount(5)
  await dialog.getByRole('button', { name: /KI überspringen/ }).click()
  decode()
  await expect(dialog.locator('.batch-item.done')).toHaveCount(30)
  release()
  await page.waitForTimeout(500)
  expect(calls.attributes).toBeLessThanOrEqual(1)
  expect(calls.cutout).toBeLessThanOrEqual(1)
  await dialog.getByRole('button', { name: 'Alle speichern (30)' }).click()
  await expect(page.locator('.garment-card')).toHaveCount(30)
  await expect(page.locator('.photo-badge')).toHaveCount(0)
})
