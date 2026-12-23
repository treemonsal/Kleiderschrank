import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanTitle,
  dominantColor,
  guessBrand,
  guessCategory,
  parseResults,
  colorFromText,
  cutoutColor,
  packshotsFirst,
} from '../src/product-search'
import {
  allowedImageUrl,
  handle,
  toResults,
} from '../server/search-worker/index.js'

describe('Produktsuche in der App', () => {
  it('kürzt Shop-Titel zu einem Stücknamen', () => {
    expect(cleanTitle("Levi's 501 Original Jeans | Zalando")).toBe(
      "Levi's 501 Original Jeans",
    )
    expect(cleanTitle("Air Force 1 '07 - Herren Sneaker online kaufen")).toBe(
      "Air Force 1 '07",
    )
    expect(cleanTitle('', 'Weisses T-Shirt')).toBe('Weisses T-Shirt')
    expect(cleanTitle("Nike Air Force 1 '07 Herren Sneaker")).toBe(
      "Nike Air Force 1 '07 Sneaker",
    )
    expect(cleanTitle('a '.repeat(60)).length).toBeLessThanOrEqual(48)
  })

  it('erkennt die Kategorie aus Titel oder Suche und rät sonst nicht', () => {
    expect(guessCategory('Nike Air Force 1')).toBe('Schuhe')
    expect(guessCategory("Levi's 501 Original")).toBe('Hosen')
    expect(guessCategory('Carhartt WIP Hoodie')).toBe('Oberteile')
    expect(guessCategory('Uniqlo Daunenjacke')).toBe('Jacken')
    expect(guessCategory('Midi Kleid Satin')).toBe('Kleider')
    expect(guessCategory('Lederuhr braun')).toBe('Accessoires')
    expect(guessCategory('Produkt 123', 'schwarze Jeans')).toBe('Hosen')
    expect(guessCategory('Leder Handschuhe')).toBe('Accessoires')
    expect(guessCategory('Vintage Jeansjacke')).toBe('Jacken')
    expect(guessCategory('Hemdkleid Leinen')).toBe('Kleider')
    expect(guessCategory('Kapuzenpullover grau')).toBe('Oberteile')
    expect(guessCategory('Produkt 123')).toBeUndefined()
  })

  it('nennt nur bekannte Marken', () => {
    expect(guessBrand('Nike Air Force 1')).toBe('Nike')
    expect(guessBrand("Levi's 501 Original")).toBe("Levi's")
    expect(guessBrand('Schwarze Jeans slim')).toBe('')
  })

  it('übernimmt nur https-Ergebnisse in der erwarteten Form', () => {
    expect(
      parseResults({
        results: [
          {
            title: 'A',
            source: 'S',
            thumbnail: 'https://t/1',
            image: 'https://i/1',
          },
          { title: 'B', thumbnail: 'http://t/2', image: 'https://i/2' },
          'kaputt',
        ],
      }),
    ).toEqual([
      {
        title: 'A',
        source: 'S',
        thumbnail: 'https://t/1',
        image: 'https://i/1',
      },
    ])
    expect(parseResults(null)).toEqual([])
  })

  it('liest die Farbe aus der Bildmitte, nicht vom weissen Rand', () => {
    const width = 20,
      height = 20
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const centre = x > 4 && x < 15 && y > 4 && y < 15
        data.set(centre ? [40, 70, 130, 255] : [255, 255, 255, 255], i)
      }
    expect(dominantColor({ width, height, data } as never)).toBe('Blau')
  })
})

const env = { SERPAPI_KEY: 'geheim' }
const from = (
  path: string,
  origin = 'https://mystyle.hahntim518.workers.dev',
) =>
  new Request(`https://suche.example.workers.dev${path}`, {
    headers: { Origin: origin },
  })

describe('Such-Server (Cloudflare Worker)', () => {
  it('antwortet nur der eigenen App', async () => {
    const response = await handle(
      from('/search?q=jeans', 'https://evil.example'),
      env,
    )
    expect(response.status).toBe(403)
  })

  it('sucht mit verstecktem Schlüssel und gibt nur Bilder zurück', async () => {
    let asked = ''
    const fetcher = async (url: URL) => {
      asked = url.toString()
      return Response.json({
        images_results: [
          {
            title: 'Jeans',
            source: 'Shop',
            thumbnail: 'https://encrypted-tbn0.gstatic.com/a',
            original: 'https://shop.example/jeans.jpg',
            link: 'https://shop.example/p',
          },
          {
            title: 'kaputt',
            original: 'http://x/y.jpg',
            thumbnail: 'https://t',
          },
        ],
      })
    }
    const response = await handle(from('/search?q=jeans'), env, fetcher)
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://mystyle.hahntim518.workers.dev',
    )
    const body = await response.json()
    expect(body.results).toEqual([
      {
        title: 'Jeans',
        source: 'Shop',
        thumbnail: 'https://encrypted-tbn0.gstatic.com/a',
        image: 'https://shop.example/jeans.jpg',
      },
    ])
    expect(asked).toContain('engine=google_images')
    expect(asked).toContain('gl=ch')
    expect(asked).toContain('api_key=geheim')
    expect(JSON.stringify(body)).not.toContain('geheim')
  })

  it('meldet ein aufgebrauchtes Kontingent und fehlende Einrichtung', async () => {
    const limit = await handle(
      from('/search?q=jeans'),
      env,
      async () => new Response('', { status: 429 }),
    )
    expect(limit.status).toBe(429)
    const setup = await handle(from('/search?q=jeans'), {})
    expect(setup.status).toBe(503)
    const short = await handle(from('/search?q=a'), env)
    expect(short.status).toBe(400)
  })

  it('lädt nur öffentliche https-Bilder bis 8 MB', async () => {
    expect(allowedImageUrl('https://shop.example/a.jpg')).toBe(true)
    expect(allowedImageUrl('http://shop.example/a.jpg')).toBe(false)
    expect(allowedImageUrl('https://127.0.0.1/a.jpg')).toBe(false)
    expect(allowedImageUrl('https://localhost/a.jpg')).toBe(false)
    expect(allowedImageUrl('https://user:pw@shop.example/a.jpg')).toBe(false)
    const png = await handle(
      from(`/image?url=${encodeURIComponent('https://shop.example/a.png')}`),
      env,
      async () =>
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'Content-Type': 'image/png' },
        }),
    )
    expect(png.status).toBe(200)
    expect(png.headers.get('Content-Type')).toBe('image/png')
    const html = await handle(
      from(`/image?url=${encodeURIComponent('https://shop.example/a')}`),
      env,
      async () =>
        new Response('<html>', { headers: { 'Content-Type': 'text/html' } }),
    )
    expect(html.status).toBe(502)
    const big = await handle(
      from(`/image?url=${encodeURIComponent('https://shop.example/b.jpg')}`),
      env,
      async () =>
        new Response('x', {
          headers: {
            'Content-Type': 'image/jpeg',
            'Content-Length': String(9 * 1024 * 1024),
          },
        }),
    )
    expect(big.status).toBe(413)
  })

  it('übernimmt höchstens 24 Ergebnisse', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      title: `T${i}`,
      original: `https://s/${i}.jpg`,
      thumbnail: `https://t/${i}`,
    }))
    expect(toResults({ images_results: many })).toHaveLength(24)
  })
})

describe('Farbe aus Titel und Freistellung', () => {
  it('liest die Farbe aus Shoptitel oder Suche', () => {
    expect(colorFromText('Schwarze Hose | Zalando')).toBe('Schwarz')
    expect(colorFromText('Levi’s 501 Dunkelblaue Jeans')).toBe('Blau')
    expect(colorFromText('Nike Air Force 1 White')).toBe('Weiss')
    expect(colorFromText('Off-White Hoodie')).toBe('Weiss')
    expect(colorFromText('Olivgrüne Feldjacke')).toBe('Grün')
    expect(colorFromText('Strickpullover in Beigeton')).toBe('Beige')
    expect(colorFromText('Navy Chino Slim')).toBe('Blau')
  })

  it('erfindet keine Farbe aus ähnlichen Wörtern', () => {
    expect(colorFromText('Rotation Sneaker')).toBe('')
    expect(colorFromText('Brotbeutel')).toBe('')
    expect(colorFromText('Carhartt Hoodie')).toBe('')
    expect(colorFromText('Sandalen')).toBe('')
  })

  it('lässt beim Freigestellten nur das Stück selbst abstimmen', () => {
    // 10 transparent brown pixels (background) and 4 opaque black ones.
    const data: number[] = []
    for (let i = 0; i < 10; i++) data.push(140, 101, 80, 0)
    for (let i = 0; i < 4; i++) data.push(30, 30, 32, 255)
    expect(
      cutoutColor({ width: 14, height: 1, data: new Uint8ClampedArray(data) }),
    ).toBe('Schwarz')
    expect(cutoutColor(null)).toBe('')
  })
})

describe('Reine Produktfotos zuerst', () => {
  afterEach(() => vi.unstubAllGlobals())
  const results = ['model-a', 'hemd-a', 'model-b', 'hemd-b'].map((name) => ({
    title: name,
    source: 'Shop',
    thumbnail: `https://vorschau.test/${name}`,
    image: `https://shop.test/${name}`,
  }))
  const order = async (
    respond: (name: string) => Promise<Response>,
    patience?: number,
  ) => {
    vi.stubGlobal('fetch', (url: string) => respond(url.split('/').pop()!))
    const sorted = await packshotsFirst(
      results,
      new AbortController().signal,
      async (preview) => {
        const name = await preview.text()
        if (name === 'kaputt') throw new Error('unlesbar')
        return name.startsWith('hemd')
      },
      patience,
    )
    return sorted.map(({ title }) => title)
  }

  it('holt sie nach vorn und lässt die Reihenfolge sonst gleich', async () => {
    expect(await order(async (name) => new Response(name))).toEqual([
      'hemd-a',
      'hemd-b',
      'model-a',
      'model-b',
    ])
  })

  it('verliert keinen Treffer, wenn Vorschauen fehlen oder unlesbar sind', async () => {
    expect(
      await order(async (name) => {
        if (name === 'model-a') throw new TypeError('offline')
        if (name === 'hemd-a') return new Response(name, { status: 404 })
        return new Response(name === 'model-b' ? 'kaputt' : name)
      }),
    ).toEqual(['hemd-b', 'model-a', 'hemd-a', 'model-b'])
  })

  it('wartet nicht auf eine Vorschau, die hängen bleibt', async () => {
    expect(
      await order(
        (name) =>
          name === 'hemd-a'
            ? new Promise<Response>(() => {})
            : Promise.resolve(new Response(name)),
        40,
      ),
    ).toEqual(['hemd-b', 'model-a', 'hemd-a', 'model-b'])
  })
})
