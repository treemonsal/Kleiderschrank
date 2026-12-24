import { test, expect, type Page } from './fixtures'
import { readFile } from 'node:fs/promises'

// Network mocks use page.route, which a controlling service worker bypasses.
test.use({ serviceWorkers: 'block' })

const AI = 'https://prithivmlmods-qwen3-vl-outpost.hf.space'
const RECOGNISED = {
  name: 'Grauer Hoodie',
  category: 'Oberteile',
  color: 'Grau',
  brand: '',
  seasons: [],
  styles: ['Casual'],
  warmth: 2,
  layer: 'mid',
  price: 89.9,
  notes: '',
}
const WARDROBE = [
  ['Weisses Shirt', 'Oberteile', 'Weiss'],
  ['Blaues Shirt', 'Oberteile', 'Blau'],
  ['Graues Shirt', 'Oberteile', 'Grau'],
  ['Jeans', 'Hosen', 'Blau'],
  ['Chino', 'Hosen', 'Beige'],
  ['Schwarze Hose', 'Hosen', 'Schwarz'],
  ['Sneaker', 'Schuhe', 'Weiss'],
]

/** Fills the wardrobe directly: this is about the verdict, not the editor. */
async function fill(page: Page, pieces: string[][]) {
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Hinzufügen', exact: true }),
  ).toBeVisible()
  await page.evaluate(async (pieces) => {
    const open = indexedDB.open('mystyle-private-wardrobe')
    await new Promise((resolve) => (open.onsuccess = resolve))
    const write = open.result.transaction('garments', 'readwrite')
    const stamp = '2026-01-01T00:00:00.000Z'
    for (const [name, category, color] of pieces)
      write.objectStore('garments').put({
        id: name,
        name,
        category,
        color,
        brand: '',
        seasons: [],
        styles: ['Casual'],
        notes: '',
        favorite: false,
        createdAt: stamp,
        updatedAt: stamp,
      })
    await new Promise((resolve) => (write.oncomplete = resolve))
    open.result.close()
  }, pieces)
  await page.reload()
}
async function openCheck(page: Page) {
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
  await page
    .getByRole('button', { name: 'Im Laden prüfen', exact: true })
    .click()
  return page.getByRole('dialog', { name: 'Im Laden prüfen' })
}
/** The free AI recognises the piece; the cut-out never answers. */
async function withAI(page: Page, answers: 'yes' | 'never' | 'down') {
  await page.addInitScript(
    (connection) =>
      localStorage.setItem('mystyle-photo-ai', JSON.stringify(connection)),
    { mode: 'community', url: AI, code: '', enabled: true },
  )
  await page.route('https://*.hf.space/**', (route) => {
    const request = route.request()
    if (answers === 'down')
      return route.fulfill({ status: 503, body: 'Service unavailable' })
    if (answers === 'never' || !request.url().startsWith(AI))
      return new Promise<void>(() => {})
    return request.method() === 'POST'
      ? route.fulfill({ json: { event_id: 'a'.repeat(32) } })
      : route.fulfill({
          contentType: 'text/event-stream',
          body: `event: complete\ndata: ${JSON.stringify([JSON.stringify(RECOGNISED)])}\n\n`,
        })
  })
}
const photo = async () => ({
  name: 'laden.png',
  mimeType: 'image/png',
  buffer: await readFile('public/icon-192.png'),
})

test('Ein Foto im Laden ergibt Urteil, Outfits und Arbeitszeit; Gekauft legt es in den Kleiderschrank', async ({
  page,
}) => {
  await withAI(page, 'yes')
  await fill(page, WARDROBE)
  const sheet = await openCheck(page)
  await sheet.getByLabel('Foto aufnehmen').setInputFiles(await photo())
  const verdict = sheet.getByRole('region', { name: 'Urteil' })
  await expect(verdict).toContainText('Ja')
  await expect(verdict).toContainText('Passt zu 3 von 3 Hosen.')
  await expect(sheet.getByLabel('Preis')).toHaveValue('89.90')
  await expect(
    sheet.getByRole('group', { name: 'Outfits' }).locator('figure'),
  ).toHaveCount(3)

  await sheet.getByRole('button', { name: 'Preis in Arbeitsstunden' }).click()
  await sheet.getByLabel('Nettolohn im Monat').fill('viel')
  await sheet.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(sheet.getByRole('alert')).toContainText('als Zahl')
  await sheet.getByLabel('Nettolohn im Monat').fill('980')
  await sheet.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(
    sheet.getByRole('button', { name: '17 Stunden Arbeit, 2 Arbeitstage' }),
  ).toBeVisible()

  await sheet.getByRole('button', { name: 'Gekauft', exact: true }).click()
  await expect(sheet).toHaveCount(0)
  await expect(
    page.getByText('Dein neues Stück liegt im Kleiderschrank.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page
    .getByRole('button', { name: 'Grauer Hoodie öffnen', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toContainText('89.90')
})

test('Ohne Foto und ohne KI reichen Art und Farbe, ein Doppel heisst Nein', async ({
  page,
}) => {
  await fill(page, [
    ...WARDROBE,
    ['Schwarze Hose 2', 'Hosen', 'Schwarz'],
    ['Schwarze Hose 3', 'Hosen', 'Schwarz'],
  ])
  const sheet = await openCheck(page)
  await expect(
    sheet.getByRole('button', { name: 'Gekauft', exact: true }),
  ).toHaveCount(0)
  await sheet.getByLabel('Art').selectOption({ label: 'Hose' })
  await sheet.getByLabel('Farbe').selectOption('Schwarz')
  const verdict = sheet.getByRole('region', { name: 'Urteil' })
  await expect(verdict).toContainText('Nein')
  await expect(verdict).toContainText('Du hast schon 3 ähnliche Stücke.')
  await expect(sheet.getByText('Schon im Kleiderschrank')).toBeVisible()
  await expect(sheet.getByRole('group', { name: 'Outfits' })).toHaveCount(0)
  // Another colour, another answer: nothing sticks.
  await sheet.getByLabel('Farbe').selectOption('Grau')
  await expect(verdict).toContainText('Ja')
  await expect(
    sheet.getByText('Nur nach Art und Farbe beurteilt.'),
  ).toBeVisible()
})

test('Ohne Netz bleibt das Prüfen von Hand möglich, Schliessen speichert nichts', async ({
  page,
}) => {
  await withAI(page, 'down')
  await fill(page, WARDROBE)
  const sheet = await openCheck(page)
  await sheet.getByLabel('Foto aufnehmen').setInputFiles(await photo())
  await expect(
    sheet.getByRole('button', { name: 'Nochmals versuchen' }),
  ).toBeVisible({ timeout: 20_000 })
  await sheet.getByLabel('Art').selectOption({ label: 'Pullover, Hoodie' })
  await sheet.getByLabel('Farbe').selectOption('Grau')
  await expect(sheet.getByRole('region', { name: 'Urteil' })).toContainText(
    'Ja',
  )
  await sheet.getByRole('button', { name: 'Schliessen', exact: true }).click()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Sneaker öffnen', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Grauer Hoodie öffnen', exact: true }),
  ).toHaveCount(0)
})

test('Selbst Gewähltes bleibt, auch wenn die Erkennung später antwortet', async ({
  page,
}) => {
  await withAI(page, 'yes')
  let answer = () => {}
  const waiting = new Promise<void>((resolve) => (answer = resolve))
  await page.route(`${AI}/gradio_api/call/**`, async (route) => {
    if (route.request().method() === 'GET') await waiting
    await route.fallback()
  })
  await fill(page, WARDROBE)
  const sheet = await openCheck(page)
  await sheet.getByLabel('Foto aufnehmen').setInputFiles(await photo())
  await sheet.getByLabel('Art').selectOption({ label: 'Hose' })
  await sheet.getByLabel('Preis').fill('49.–')
  answer()
  await expect(sheet.getByLabel('Farbe')).toHaveValue('Grau')
  await expect(sheet.getByLabel('Art').locator('option:checked')).toHaveText(
    'Hose',
  )
  await expect(sheet.getByLabel('Preis')).toHaveValue('49.–')
})
