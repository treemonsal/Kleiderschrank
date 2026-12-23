import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from './base'

test('Erster Start: Grundstücke antippen und gemeinsam hinzufügen, mit Google-Hinweis', async ({
  page,
}) => {
  await page.addInitScript(() => {
    ;(
      window as unknown as { __MYSTYLE_GOOGLE_CLIENT_ID__: string }
    ).__MYSTYLE_GOOGLE_CLIENT_ID__ = 'test.apps.googleusercontent.com'
  })
  await page.goto('/')
  const starter = page.getByRole('region', { name: 'Was besitzt du?' })
  await expect(starter).toBeVisible()
  await expect(
    starter.getByRole('button', { name: 'Mit Google anmelden' }),
  ).toBeVisible()
  // No dead button: adding appears once something is picked.
  await expect(
    starter.getByRole('button', { name: /^\d+ Stücke? hinzufügen$/ }),
  ).toHaveCount(0)
  for (const name of ['Weisses T-Shirt', 'Blaue Jeans', 'Weisse Sneaker'])
    await starter.getByRole('button', { name }).click()
  await starter.getByRole('button', { name: 'Blaue Jeans' }).click()
  await starter.getByRole('button', { name: 'Blaue Jeans' }).click()
  await starter.getByRole('button', { name: '3 Stücke hinzufügen' }).click()
  await expect(
    page.getByRole('region', { name: 'Was besitzt du?' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('region', { name: 'Dein Tagesoutfit' }).getByRole('button', {
      name: 'Blaue Jeans öffnen',
      exact: true,
    }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await expect(page.locator('.profile-stats')).toHaveText(/Stücke\s*3/)
  // Zero counts stay hidden.
  await expect(page.locator('.profile-stats')).not.toContainText('Getragen')
})

test('Eigenes Profilbild wählen, entfernen und mitsichern', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page.getByRole('button', { name: 'Profil bearbeiten' }).click()
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 300
    canvas.height = 200
    const c = canvas.getContext('2d')!
    c.fillStyle = '#9fc4a3'
    c.fillRect(0, 0, 300, 200)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByLabel('Profilfoto wählen').setInputFiles({
    name: 'ich.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  })
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  const avatar = page.locator('.profile-head .profile-avatar img')
  await expect(avatar).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  // In the backup, and accepted when read back.
  await page
    .getByRole('button', { name: 'Einstellungen öffnen', exact: true })
    .click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Sicherung exportieren/ }).click()
  const stream = await (await download).createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  expect(data.preferences.avatar).toMatch(/^data:image\/jpeg;base64,/)
  await page.getByRole('button', { name: 'Zurück zum Profil' }).click()
  await page.getByRole('button', { name: 'Profil bearbeiten' }).click()
  await page
    .getByRole('button', { name: 'Eigenes Profilfoto entfernen' })
    .click()
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(avatar).toHaveCount(0)
})

test('Lang drücken öffnet Schnellaktionen statt des Webmenüs', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .getByRole('region', { name: 'Was besitzt du?' })
    .getByRole('button', { name: 'Weisses T-Shirt' })
    .click()
  await page.getByRole('button', { name: '1 Stück hinzufügen' }).click()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  const card = page.locator('.garment-card').first()
  const box = (await card.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(600)
  await page.mouse.up()
  const menu = page.getByRole('dialog', { name: 'Weisses T-Shirt' })
  await expect(menu).toBeVisible()
  await menu.getByRole('button', { name: 'In die Wäsche legen' }).click()
  await expect(menu).toHaveCount(0)
  await page.getByRole('button', { name: 'Nur Wäsche' }).click()
  await expect(page.locator('.garment-card')).toHaveCount(1)
  // The web menu is switched off over the UI.
  expect(
    await card.evaluate(
      (node) =>
        getComputedStyle(node).getPropertyValue('-webkit-touch-callout') ||
        'none',
    ),
  ).toBe('none')
})

test('Journal und Einstellungen: Zurück-Knopf und Wischen vom Rand', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  await page.getByRole('button', { name: 'Zurück zum Profil' }).click()
  await expect(
    page.getByRole('button', { name: 'Profil bearbeiten' }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Einstellungen öffnen', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Einstellungen', exact: true }),
  ).toBeVisible()
  // A swipe from the left edge goes back, like on iOS.
  await page.evaluate(() => {
    const touch = (x: number) =>
      new Touch({
        identifier: 1,
        target: document.body,
        clientX: x,
        clientY: 400,
      })
    window.dispatchEvent(
      new TouchEvent('touchstart', {
        touches: [touch(8)],
        changedTouches: [touch(8)],
      }),
    )
    window.dispatchEvent(
      new TouchEvent('touchend', { touches: [], changedTouches: [touch(160)] }),
    )
  })
  await expect(
    page.getByRole('button', { name: 'Profil bearbeiten' }),
  ).toBeVisible()
})

test('Haptik bei wichtigen Tipps, nie bei reduzierter Bewegung', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const calls: unknown[] = []
    ;(window as unknown as { __vibrations: unknown[] }).__vibrations = calls
    Object.defineProperty(navigator, 'vibrate', {
      value: (pattern: unknown) => {
        calls.push(pattern)
        return true
      },
      configurable: true,
    })
  })
  await page.goto('/')
  await page
    .getByRole('region', { name: 'Was besitzt du?' })
    .getByRole('button', { name: 'Blaue Jeans' })
    .click()
  const count = () =>
    page.evaluate(
      () =>
        (window as unknown as { __vibrations: unknown[] }).__vibrations.length,
    )
  expect(await count()).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page
    .getByRole('region', { name: 'Was besitzt du?' })
    .getByRole('button', { name: 'Blaue Jeans' })
    .click()
  expect(await count()).toBe(1)
})

test('Startbilder für das iPhone und deckende Statusleiste', async ({
  page,
}) => {
  await page.goto('/')
  const links = page.locator('link[rel="apple-touch-startup-image"]')
  expect(await links.count()).toBeGreaterThanOrEqual(10)
  const href = await links.first().getAttribute('href')
  const response = await page.request.get(href!)
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('image/png')
  await expect(
    page.locator('meta[name="apple-mobile-web-app-status-bar-style"]'),
  ).toHaveAttribute('content', 'black')
})

test('Erster Start zeigt echte Fotos und speichert sie mit', async ({
  page,
}) => {
  // With reduced motion no animation lifts the photos out of the black.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const png = await readFile('public/icon-192.png')
  await page.addInitScript(() => {
    ;(
      window as unknown as { __MYSTYLE_SEARCH_URL__: string }
    ).__MYSTYLE_SEARCH_URL__ = 'https://suche.test'
  })
  let loaded = 0
  await page.route('https://suche.test/image**', (route) => {
    loaded++
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: 'image/png',
      body: png,
    })
  })
  await page.goto('/')
  const starter = page.getByRole('region', { name: 'Was besitzt du?' })
  const photos = starter.locator('.garment-picture img')
  await expect(photos).toHaveCount(12)
  expect(loaded).toBe(12)
  for (const photo of await photos.all())
    await expect(photo).toHaveCSS('opacity', '1')
  await starter.getByRole('button', { name: 'Grauer Hoodie' }).click()
  await starter.getByRole('button', { name: '1 Stück hinzufügen' }).click()
  const photo = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open('mystyle-private-wardrobe')
          open.onsuccess = () => {
            const request = open.result
              .transaction('garments')
              .objectStore('garments')
              .getAll()
            request.onsuccess = () =>
              resolve(request.result[0]?.photo?.size ?? 0)
          }
        }),
    )
  await expect.poll(photo).toBeGreaterThan(0)
})

/** A blue shirt with a soft shadow on white, as a shop shows it. */
async function shopShirt(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 400
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 400, 400)
    context.shadowColor = 'rgba(0, 0, 0, 0.35)'
    context.shadowBlur = 16
    context.shadowOffsetY = 8
    context.fillStyle = '#2f5fae'
    context.fillRect(120, 80, 160, 240)
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
  })
  return Buffer.from(data, 'base64')
}

test('Produktfotos verlieren den weissen Hintergrund auch ohne KI', async ({
  page,
}) => {
  await page.addInitScript(() => {
    ;(
      window as unknown as { __MYSTYLE_SEARCH_URL__: string }
    ).__MYSTYLE_SEARCH_URL__ = 'https://suche.test'
  })
  const shirt = await shopShirt(page)
  await page.route('https://suche.test/image**', (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: 'image/jpeg',
      body: shirt,
    }),
  )
  await page.goto('/')
  const starter = page.getByRole('region', { name: 'Was besitzt du?' })
  await expect(starter.locator('.garment-picture.is-cutout img')).toHaveCount(
    12,
  )
  await starter.getByRole('button', { name: 'Blaues Hemd' }).click()
  await starter.getByRole('button', { name: '1 Stück hinzufügen' }).click()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  const picture = page.locator('.garment-grid .garment-picture.is-cutout img')
  await expect(picture).toHaveCount(1)
  // Corner clear, piece solid, and no light seam where the shadow was.
  const seen = await picture.evaluate(async (image: HTMLImageElement) => {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data, width, height } = context.getImageData(
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const middle = ((height >> 1) * width + (width >> 1)) * 4
    let light = 0
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3] > 40 && data[i] > 150) light++
    return {
      corner: data[3],
      middle: [...data.slice(middle, middle + 4)],
      light,
    }
  })
  expect(seen.corner).toBe(0)
  expect(seen.middle[3]).toBe(255)
  expect(seen.middle[2]).toBeGreaterThan(seen.middle[0] + 60)
  expect(seen.light).toBe(0)
})

test('Ein Stück aus einer alten Version verliert den weissen Kasten nach dem Start', async ({
  page,
}) => {
  await page.goto('/')
  await expect(
    page.getByRole('region', { name: 'Was besitzt du?' }),
  ).toBeVisible()
  const shirt = (await shopShirt(page)).toString('base64')
  await page.evaluate(async (photo) => {
    const stamp = '2026-11-02T08:00:00.000Z'
    const blob = await (await fetch(`data:image/jpeg;base64,${photo}`)).blob()
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('mystyle-private-wardrobe')
      open.onsuccess = () => {
        const write = open.result.transaction('garments', 'readwrite')
        write.objectStore('garments').put({
          id: 'altes-hemd',
          name: 'Altes Hemd',
          category: 'Oberteile',
          color: 'Blau',
          brand: '',
          seasons: [],
          styles: [],
          notes: '',
          favorite: false,
          photo: blob,
          createdAt: stamp,
          updatedAt: stamp,
        })
        write.oncomplete = () => {
          open.result.close()
          resolve()
        }
        write.onerror = () => reject(write.error)
      }
    })
  }, shirt)
  await page.reload()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  const piece = page.locator('.garment-grid .garment-picture')
  await expect(piece).toHaveCount(1)
  await expect(piece).toHaveClass(/is-cutout/)

  // Back to the original by hand: the next start leaves it alone.
  await piece.click()
  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click()
  await page.getByText('Hintergrund mit KI entfernen').click()
  await page.getByRole('button', { name: 'Originalfoto verwenden' }).click()
  await page.getByRole('button', { name: 'Änderungen speichern' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(piece).not.toHaveClass(/is-cutout/)
  await page.reload()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await expect(piece).toHaveCount(1)
  await page.waitForTimeout(4_000)
  await expect(piece).not.toHaveClass(/is-cutout/)
})

test('Ein Browser ohne Hintergrundprozesse stellt Produktfotos trotzdem frei', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'Worker')
    ;(
      window as unknown as { __MYSTYLE_SEARCH_URL__: string }
    ).__MYSTYLE_SEARCH_URL__ = 'https://suche.test'
  })
  const shirt = await shopShirt(page)
  await page.route('https://suche.test/image**', (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: 'image/jpeg',
      body: shirt,
    }),
  )
  await page.goto('/')
  expect(await page.evaluate(() => 'Worker' in window)).toBe(false)
  await expect(
    page.locator('.starter-piece .garment-picture.is-cutout img'),
  ).toHaveCount(12)
})

test('Ohne KI stellt die Schere ein Produktfoto frei, bei anderen Fotos erklärt sie sich', async ({
  page,
}) => {
  const cases = [
    { name: 'Shop-Hemd', photo: await shopShirt(page), cut: true },
    {
      name: 'Zimmerfoto',
      photo: await readFile('public/icon-192.png'),
      cut: false,
    },
  ]
  const dialog = page.getByRole('dialog')
  await page.goto('/')
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  for (const { name, photo, cut } of cases) {
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
    await dialog
      .getByLabel('Aus Galerie wählen')
      .setInputFiles({ name: 'foto', mimeType: 'image/png', buffer: photo })
    await dialog.getByLabel('Name', { exact: false }).fill(name)
    await dialog
      .getByRole('button', { name: 'In den Kleiderschrank legen' })
      .click()
    await page.getByRole('button', { name: `${name} öffnen` }).click()
    const picture = dialog.locator('.detail-photo .garment-picture')
    await expect(picture).not.toHaveClass(/is-cutout/)
    await dialog.getByRole('button', { name: 'Neu freistellen' }).click()
    if (cut) await expect(picture).toHaveClass(/is-cutout/)
    else
      await expect(dialog.getByRole('alert')).toContainText(
        'nur mit der kostenlosen KI',
      )
    await dialog.getByRole('button', { name: 'Schliessen' }).click()
  }
})

test('Ohne Fotos bleiben die Zeichnungen, und die Kategorien scrollen nur seitlich', async ({
  page,
}) => {
  await page.goto('/')
  const starter = page.getByRole('region', { name: 'Was besitzt du?' })
  await expect(starter.locator('.garment-picture img')).toHaveCount(0)
  await expect(starter.locator('.photo-placeholder')).toHaveCount(12)
  await starter.getByRole('button', { name: 'Blaue Jeans' }).click()
  await starter.getByRole('button', { name: '1 Stück hinzufügen' }).click()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  const row = page.getByRole('group', { name: 'Kategorie filtern' })
  expect(
    await row.evaluate((node) => {
      const style = getComputedStyle(node)
      return [style.overflowY, style.touchAction]
    }),
  ).toEqual(['hidden', 'pan-x'])
})

test('Ein geplantes Outfit lässt sich mit einem Tipp entfernen und zurückholen', async ({
  page,
}) => {
  await page.goto('/')
  const day = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const stamp = '2026-01-01T00:00:00.000Z'
  const garments = (['Oberteile', 'Hosen', 'Schuhe'] as const).map(
    (category, index) => ({
      id: `plan-${index}`,
      name: ['Plan-Hemd', 'Plan-Hose', 'Plan-Schuhe'][index],
      category,
      color: 'Blau',
      brand: '',
      notes: '',
      styles: [],
      seasons: [],
      favorite: false,
      createdAt: stamp,
      updatedAt: stamp,
    }),
  )
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page
    .getByRole('button', { name: 'Einstellungen öffnen', exact: true })
    .click()
  await page.getByLabel('Sicherungsdatei', { exact: true }).setInputFiles({
    name: 'plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        app: 'MyStyle',
        version: 4,
        garments,
        outfits: [
          {
            id: 'plan-look',
            name: 'Geplant',
            garmentIds: garments.map((item) => item.id),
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
            id: day,
            day,
            outfitId: 'plan-look',
            status: 'planned',
            note: '',
            createdAt: stamp,
            updatedAt: stamp,
          },
        ],
        weather: null,
      }),
    ),
  })
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Sicherung importieren', exact: true })
    .click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByRole('button', { name: 'Planung entfernen' }).click()
  await expect(page.getByText('Planung entfernt')).toBeVisible()
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Planung entfernen' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Planung entfernen' }).click()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Planung entfernen' }),
  ).toHaveCount(0)
})

test('Stilprofil springt unter die Kopfzeile, die Einstellungen beginnen oben', async ({
  page,
}) => {
  await page.goto('/')
  const starter = page.getByRole('region', { name: 'Was besitzt du?' })
  await starter.getByRole('button', { name: 'Blaue Jeans' }).click()
  await starter.getByRole('button', { name: '1 Stück hinzufügen' }).click()
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  await page.getByRole('button', { name: 'Stilprofil', exact: true }).click()
  const section = page.locator('#style-profile')
  await expect(section).toBeVisible()
  const gap = () =>
    page.evaluate(() => {
      const bottom = document
        .querySelector('.app-header')!
        .getBoundingClientRect().bottom
      const top = document
        .querySelector('#style-profile')!
        .getBoundingClientRect().top
      return Math.round(top - bottom)
    })
  await expect.poll(gap).toBeGreaterThanOrEqual(0)
  await page.getByRole('button', { name: 'Zurück zum Profil' }).click()
  await page
    .getByRole('button', { name: 'Einstellungen öffnen', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Einstellungen', exact: true }),
  ).toBeInViewport()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})
