import { test, expect, type Page } from './base'
const stamp = '2026-01-01T00:00:00.000Z'
const garments = [
  {
    id: 'blue',
    name: 'Blaues Hemd',
    category: 'Oberteile',
    color: 'Blau',
    styles: ['Minimalistisch'],
  },
  {
    id: 'red',
    name: 'Rotes Shirt',
    category: 'Oberteile',
    color: 'Rot',
    styles: ['Sportlich'],
  },
  {
    id: 'pants',
    name: 'Graue Hose',
    category: 'Hosen',
    color: 'Grau',
    styles: [],
  },
  {
    id: 'shoes',
    name: 'Weisse Sneaker',
    category: 'Schuhe',
    color: 'Weiss',
    styles: [],
  },
].map((item) => ({
  ...item,
  brand: '',
  seasons: [],
  notes: '',
  favorite: false,
  createdAt: stamp,
  updatedAt: stamp,
}))
async function importData(page: Page, data?: unknown) {
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page
    .getByRole('button', { name: 'Einstellungen öffnen', exact: true })
    .click()
  await page.getByLabel('Sicherungsdatei', { exact: true }).setInputFiles({
    name: 'personal.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify(
        data ?? {
          app: 'MyStyle',
          version: 4,
          garments,
          // One outfit worn long ago: the style check invitation waits for
          // a first worn or rated outfit.
          outfits: [
            {
              id: 'worn-once',
              name: 'Alltag',
              garmentIds: ['blue', 'pants', 'shoes'],
              occasion: 'Alltag',
              season: 'Alle',
              style: 'Alle',
              favorite: false,
              createdAt: stamp,
              updatedAt: stamp,
            },
          ],
          feedback: [],
          preferences: null,
          calendar: [
            {
              id: '2026-01-02',
              day: '2026-01-02',
              outfitId: 'worn-once',
              status: 'worn',
              note: '',
              createdAt: stamp,
              updatedAt: stamp,
            },
          ],
          weather: null,
        },
      ),
    ),
  })
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Sicherung importieren', exact: true })
    .click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
}
async function exported(page: Page) {
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page
    .getByRole('button', { name: 'Einstellungen öffnen', exact: true })
    .click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Sicherung exportieren/ }).click()
  const stream = await (await download).createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return JSON.parse(Buffer.concat(chunks).toString())
}
async function completeStyleCheck(page: Page) {
  await page
    .getByRole('button', { name: 'Stilcheck starten', exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: 'Minimalistisch', exact: true })
    .click()
  await dialog.getByRole('button', { name: 'Weiter', exact: true }).click()
  await dialog
    .getByRole('button', { name: 'Lieblingsfarbe: Blau', exact: true })
    .click()
  await dialog
    .getByRole('button', { name: 'Seltener: Rot', exact: true })
    .click()
  await dialog
    .getByRole('combobox', {
      name: 'Wie farbig sollen deine Outfits sein?',
      exact: true,
    })
    .selectOption('neutral')
  await dialog.getByRole('button', { name: 'Weiter', exact: true }).click()
  await dialog
    .getByRole('combobox', {
      name: 'Wofür suchst du meistens Outfits?',
      exact: true,
    })
    .selectOption('Büro')
  await dialog
    .getByRole('combobox', {
      name: 'Wie viel Abwechslung möchtest du?',
      exact: true,
    })
    .selectOption('explore')
  await dialog
    .getByRole('button', { name: 'Stilprofil speichern', exact: true })
    .click()
  await expect(dialog).not.toBeVisible()
}

test('Stilcheck wirkt auf den ersten Look, bleibt gespeichert und kann später bearbeitet werden', async ({
  page,
}) => {
  await page.goto('/')
  await importData(page)
  const external: string[] = []
  page.on('request', (request) => {
    if (request.url().startsWith('https://')) external.push(request.url())
  })
  await completeStyleCheck(page)
  const look = page.getByRole('region', { name: 'Dein Tagesoutfit' })
  await expect(
    look.getByRole('button', { name: 'Blaues Hemd öffnen', exact: true }),
  ).toBeVisible()
  await expect(
    look.getByRole('button', { name: 'Rotes Shirt öffnen', exact: true }),
  ).not.toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('region', { name: 'Persönlicher Stilcheck' }),
  ).not.toBeVisible()
  const data = await exported(page)
  expect(data.preferences.styles).toEqual(['Minimalistisch'])
  expect(data.preferences.colors).toEqual(['Blau'])
  expect(data.preferences.styleProfile).toMatchObject({
    status: 'completed',
    variety: 'explore',
    avoidColors: ['Rot'],
    colorMood: 'neutral',
    usualOccasion: 'Büro',
  })
  await page
    .getByRole('button', { name: 'Stilprofil bearbeiten', exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByRole('button', { name: 'Minimalistisch', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(
    dialog.getByRole('button', { name: 'Seltener: Rot', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await dialog
    .getByRole('button', { name: 'Lieblingsfarbe: Rot', exact: true })
    .click()
  await expect(
    dialog.getByRole('button', { name: 'Seltener: Rot', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
  await dialog.getByRole('button', { name: 'Schliessen', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Ungespeicherte Änderungen',
  )
  await dialog.getByRole('button', { name: 'Verwerfen', exact: true }).click()
  const unchanged = await exported(page)
  expect(unchanged.preferences.styleProfile).toEqual(
    data.preferences.styleProfile,
  )
  expect(external).toEqual([])
})

test('Später verschwindet dauerhaft und lässt den Stilcheck unter Mehr erreichbar', async ({
  page,
}) => {
  await page.goto('/')
  await importData(page)
  const invite = page.getByRole('region', { name: 'Persönlicher Stilcheck' })
  await expect(invite).toBeVisible()
  await invite.getByRole('button', { name: 'Später', exact: true }).click()
  await expect(invite).not.toBeVisible()
  await page.reload()
  await expect(invite).not.toBeVisible()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page
    .getByRole('button', { name: 'Einstellungen öffnen', exact: true })
    .click()
  await expect(
    page
      .getByRole('region', { name: 'Dein Stilprofil', exact: true })
      .getByRole('button', { name: 'Stilcheck starten' }),
  ).toBeVisible()
})

test('Tagesoutfit lässt sich mit Grund ablehnen und die Bewertung gezielt zurücknehmen', async ({
  page,
}) => {
  await page.goto('/')
  await importData(page)
  const look = page.getByRole('region', { name: 'Dein Tagesoutfit' })
  const before = await look.locator('.outfit-piece').allTextContents()
  await look
    .getByRole('button', { name: 'Tagesoutfit: Passt nicht', exact: true })
    .click()
  await expect(look.getByText('Grund angeben, freiwillig')).toBeVisible()
  await look
    .getByRole('button', { name: 'Tagesoutfit: Passt nicht', exact: true })
    .click()
  await expect(look.getByText('Grund angeben, freiwillig')).toHaveCount(0)
  expect((await exported(page)).feedback).toHaveLength(0)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await look
    .getByRole('button', { name: 'Tagesoutfit: Passt nicht', exact: true })
    .click()
  await look
    .getByRole('button', { name: 'Farben passen nicht', exact: true })
    .click()
  await expect(look.getByText('Grund angeben, freiwillig')).toHaveCount(0)
  await expect
    .poll(() => look.locator('.outfit-piece').allTextContents())
    .not.toEqual(before)
  const data = await exported(page)
  expect(data.feedback).toHaveLength(1)
  expect(data.feedback[0]).toMatchObject({
    verdict: 'rejected',
    reason: 'colors',
    occasion: 'Alltag',
  })
  await page
    .getByRole('button', { name: 'Bewertungen ansehen (1)', exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Bewertung zurücknehmen', exact: true })
    .click()
  await expect(
    page
      .getByRole('dialog')
      .getByText(
        'Noch keine Bewertungen. Nutze die Daumen an deinen Outfits.',
        {
          exact: true,
        },
      ),
  ).toBeVisible()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Schliessen', exact: true })
    .click()
  const undone = await exported(page)
  expect(undone.feedback).toHaveLength(0)
  expect(undone.garments).toEqual(data.garments)
  expect(undone.outfits).toEqual(data.outfits)
})

test('Likes bleiben nach Neustart erhalten und Zurücksetzen schützt das Stilprofil', async ({
  page,
}) => {
  await page.goto('/')
  await importData(page)
  await completeStyleCheck(page)
  const like = page.getByRole('button', {
    name: 'Tagesoutfit: Gefällt mir',
    exact: true,
  })
  await expect(like.locator('svg')).toHaveAttribute('fill', 'none')
  await like.click()
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  await expect(like.locator('svg')).toHaveAttribute('fill', 'currentColor')
  await page.reload()
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  const before = await exported(page)
  await page
    .getByRole('button', { name: 'Bewertungen ansehen (1)', exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: 'Gelerntes zurücksetzen', exact: true })
    .click()
  await dialog.getByRole('button', { name: 'Behalten', exact: true }).click()
  await expect(
    dialog.getByRole('button', { name: 'Bewertung zurücknehmen', exact: true }),
  ).toBeVisible()
  await dialog
    .getByRole('button', { name: 'Gelerntes zurücksetzen', exact: true })
    .click()
  await dialog
    .getByRole('button', { name: 'Alle Bewertungen zurücksetzen', exact: true })
    .click()
  await dialog.getByRole('button', { name: 'Schliessen', exact: true }).click()
  const after = await exported(page)
  expect(after.feedback).toHaveLength(0)
  expect(after.preferences.styleProfile).toEqual(
    before.preferences.styleProfile,
  )
  expect(after.garments).toEqual(before.garments)
})

test('Profil und Feedback sind per Sicherung auf einem zweiten Gerät nutzbar', async ({
  page,
  newDevice,
}) => {
  await page.goto('/')
  await importData(page)
  await completeStyleCheck(page)
  await page
    .getByRole('button', { name: 'Tagesoutfit: Gefällt mir', exact: true })
    .click()
  const data = await exported(page)
  const context = await newDevice()
  const other = await context.newPage()
  await other.goto('/')
  // A fresh device has nothing worn yet, so no style check is offered.
  await expect(
    other.getByRole('region', { name: 'Persönlicher Stilcheck' }),
  ).toHaveCount(0)
  await importData(other, data)
  await expect(
    other.getByRole('region', { name: 'Persönlicher Stilcheck' }),
  ).not.toBeVisible()
  await expect(
    other.getByRole('button', {
      name: 'Tagesoutfit: Gefällt mir',
      exact: true,
    }),
  ).toHaveAttribute('aria-pressed', 'true')
  const restored = await exported(other)
  expect(restored.preferences.styleProfile).toEqual(
    data.preferences.styleProfile,
  )
  expect(restored.feedback).toEqual(data.feedback)
  await context.close()
})

test('Stilcheck ist auf kleinem Bildschirm bedienbar und respektiert reduzierte Bewegung', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await importData(page)
  await page
    .getByRole('button', { name: 'Stilcheck starten', exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(
    dialog.getByRole('button', {
      name: 'Lieblingsfarbe: Schwarz',
      exact: true,
    }),
  ).toBeVisible()
  expect(
    await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true)
  const bounds = await dialog
    .getByRole('button', { name: 'Lieblingsfarbe: Blau', exact: true })
    .boundingBox()
  expect(bounds?.height).toBeGreaterThanOrEqual(44)
  await page.screenshot({
    path: info.outputPath('style-check-320.png'),
    fullPage: true,
  })
  await dialog.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(dialog.locator('fieldset')).toBeFocused()
  await dialog
    .getByRole('button', { name: 'Stilprofil speichern', exact: true })
    .click()
  await expect(dialog).not.toBeVisible()
})
