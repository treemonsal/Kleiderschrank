import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript worker without type declarations
import { allowedImageUrl, handle } from '../server/search-worker/index.js'

const env = { SERPAPI_KEY: 'geheim' }
const image = (target: string) =>
  new Request(
    `https://suche.example.workers.dev/image?url=${encodeURIComponent(target)}`,
    { headers: { Origin: 'https://mystyle.hahntim518.workers.dev' } },
  )
const picture = (body: BodyInit = new Uint8Array([1, 2, 3])) =>
  new Response(body, { headers: { 'Content-Type': 'image/jpeg' } })

/** Follows redirects like the real fetch unless told not to. */
function web(pages: Record<string, () => Response>) {
  const asked: string[] = []
  const fetcher = async (
    target: string,
    init: RequestInit = {},
  ): Promise<Response> => {
    asked.push(target)
    const response = pages[target]()
    const next = response.headers.get('Location')
    return next && init.redirect !== 'manual'
      ? fetcher(new URL(next, target).href, init)
      : response
  }
  return { asked, fetcher }
}
const redirect = (to: string) => () =>
  new Response(null, { status: 302, headers: { Location: to } })

describe('Bild-Server', () => {
  it('folgt Weiterleitungen nur zu öffentlichen https-Adressen', async () => {
    const inside = web({
      'https://shop.example/a.jpg': redirect('http://192.168.1.1/admin'),
      'http://192.168.1.1/admin': () => picture(),
    })
    const blocked = await handle(
      image('https://shop.example/a.jpg'),
      env,
      inside.fetcher,
    )
    expect(blocked.status).toBe(502)
    expect(inside.asked).toEqual(['https://shop.example/a.jpg'])

    const moved = web({
      'https://shop.example/a.jpg': redirect('/b.jpg'),
      'https://shop.example/b.jpg': redirect('https://cdn.example/c.jpg'),
      'https://cdn.example/c.jpg': () => picture(),
    })
    const found = await handle(
      image('https://shop.example/a.jpg'),
      env,
      moved.fetcher,
    )
    expect(found.status).toBe(200)
    expect((await found.arrayBuffer()).byteLength).toBe(3)

    const circle = web({
      'https://shop.example/a.jpg': redirect('https://shop.example/a.jpg'),
    })
    const endless = await handle(
      image('https://shop.example/a.jpg'),
      env,
      circle.fetcher,
    )
    expect(endless.status).toBe(502)
    expect(circle.asked.length).toBeLessThan(10)
  })

  it('bricht zu grosse Bilder ohne Längenangabe früh ab', async () => {
    let sent = 0
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024 * 1024
        if (sent > 60 * 1024 * 1024) controller.close()
        else controller.enqueue(new Uint8Array(1024 * 1024))
      },
    })
    const { fetcher } = web({
      'https://shop.example/a.jpg': () => picture(endless),
    })
    const response = await handle(
      image('https://shop.example/a.jpg'),
      env,
      fetcher,
    )
    expect(response.status).toBe(413)
    expect(sent).toBeLessThan(12 * 1024 * 1024)
  })

  it('lehnt interne Namen auch mit Punkt am Ende ab', () => {
    expect(allowedImageUrl('https://localhost./a.jpg')).toBe(false)
    expect(allowedImageUrl('https://drucker.local./a.jpg')).toBe(false)
    expect(allowedImageUrl('https://shop.example./a.jpg')).toBe(true)
  })
})
