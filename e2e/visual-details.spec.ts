import { expect, test, type Page } from './fixtures'

/** Puts a small wardrobe straight into the test browser's database. */
async function seed(page: Page) {
  await page.goto('/')
  await expect(page.locator('.home-view')).toBeVisible()
  await page.evaluate(async () => {
    const at = '2026-01-01T12:00:00.000Z'
    const pieces = [
      ['Hemd', 'Oberteile', 'Weiss'],
      ['Shirt', 'Oberteile', 'Schwarz'],
      ['Jeans', 'Hosen', 'Blau'],
      ['Chino', 'Hosen', 'Beige'],
      ['Sneaker', 'Schuhe', 'Weiss'],
      ['Boots', 'Schuhe', 'Schwarz'],
    ]
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('mystyle-private-wardrobe')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const write = database.transaction('garments', 'readwrite')
      for (const [name, category, color] of pieces)
        write.objectStore('garments').put({
          id: name,
          name,
          category,
          color,
          brand: '',
          seasons: [],
          styles: [],
          notes: '',
          favorite: false,
          createdAt: at,
          updatedAt: at,
        })
      write.oncomplete = () => resolve()
      write.onerror = () => reject(write.error)
    })
    database.close()
  })
  await page.reload()
  await expect(page.locator('.figure-tile').first()).toBeVisible()
}

test('der Rahmen neuer Teile in der Vorschau wird nicht abgeschnitten', async ({
  page,
}) => {
  await seed(page)
  await page.getByRole('button', { name: 'Ähnlich', exact: true }).click()
  await expect(page.locator('.figure-tile.is-new').first()).toBeVisible()
  const cut = await page.locator('.figure-tile.is-new').evaluateAll((tiles) =>
    tiles.some((tile) => {
      const style = getComputedStyle(tile),
        reach = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
      const box = tile.getBoundingClientRect(),
        view = tile.closest('.day-slide-viewport')!.getBoundingClientRect()
      return box.left - reach < view.left || box.right + reach > view.right
    }),
  )
  expect(cut).toBe(false)
})

test('Listen und Karten haben saubere Ecken und Abstände', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  const rows = page.locator('.journal-forgotten .journal-row')
  await expect(rows.first()).toBeVisible()
  const radii = await rows.evaluateAll((all) =>
    all.map((row) => getComputedStyle(row).borderRadius),
  )
  expect(radii.length).toBeGreaterThan(2)
  for (const radius of radii.slice(1, -1)) expect(radius).toBe('0px')

  await page.getByRole('button', { name: 'Zurück zum Profil' }).click()
  await page.getByRole('button', { name: 'Einstellungen öffnen' }).click()
  const inset = await page.locator('.install-help').evaluate((card) => {
    const icon = card.querySelector('svg')!.getBoundingClientRect()
    return icon.left - card.getBoundingClientRect().left
  })
  expect(inset).toBeGreaterThanOrEqual(12)
})
