import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, saveGarment } from '../src/db'
import type { Garment } from '../src/model'
import { cutOutOldPhotos } from '../src/old-photos'
import { holdPhotoJob } from '../src/photo-queue'

const cut = vi.hoisted(() => vi.fn())
vi.mock('../src/packshot-cutout', () => ({ packshotCutout: cut }))

const OLD = '2026-11-02T08:00:00.000Z'
const free = () => new Blob(['frei'], { type: 'image/png' })
const piece = (id: string, more: Partial<Garment> = {}): Garment => ({
  id,
  name: id,
  category: 'Oberteile',
  color: 'Blau',
  brand: '',
  seasons: [],
  styles: [],
  notes: '',
  favorite: false,
  photo: new Blob([id], { type: 'image/jpeg' }),
  createdAt: OLD,
  updatedAt: OLD,
  ...more,
})
const cutouts = async () =>
  (await db.garments.toArray()).filter((item) => item.cutout).map((i) => i.id)
/** What «Originalfoto verwenden» in the editor does. */
async function backToOriginal(id: string) {
  const { cutout: _cutout, ...rest } = (await db.garments.get(id))!
  await db.garments.put(rest)
}

describe('Stücke aus früheren Versionen', () => {
  beforeEach(async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    })
    cut.mockReset().mockImplementation(async () => free())
    await db.garments.clear()
    await db.photoJobs.clear()
  })

  it('stellt alte Stücke frei und behält Originalfoto und Angaben', async () => {
    await db.garments.bulkAdd([
      piece('hemd'),
      piece('sortiert', { archivedAt: OLD }),
      piece('ohne-foto', { photo: undefined }),
    ])
    await cutOutOldPhotos()
    expect(await cutouts()).toEqual(['hemd', 'sortiert'])
    const { cutout, updatedAt, ...rest } = (await db.garments.get('hemd'))!
    const { updatedAt: before, ...same } = piece('hemd')
    expect(cutout?.type).toBe('image/png')
    expect(updatedAt > before).toBe(true)
    expect(rest).toEqual(same)
    expect(await rest.photo!.text()).toBe('hemd')
  })

  it('lässt Stücke in Ruhe, die seit 0.51.0 dazukamen', async () => {
    await db.garments.add(
      piece('neu', { createdAt: '2026-12-24T09:00:00.000Z' }),
    )
    await cutOutOldPhotos()
    expect(cut).not.toHaveBeenCalled()
    expect(await cutouts()).toEqual([])
  })

  it('nimmt ein bewusst gewähltes Originalfoto nie wieder weg', async () => {
    await db.garments.bulkAdd([
      piece('hemd'),
      piece('von-der-ki', { cutout: free() }),
    ])
    await cutOutOldPhotos()
    await backToOriginal('hemd')
    await backToOriginal('von-der-ki')
    await cutOutOldPhotos()
    expect(await cutouts()).toEqual([])
    expect(cut).toHaveBeenCalledTimes(1)
  })

  it('versucht ein ungeeignetes Foto nur einmal, die anderen gehen weiter', async () => {
    cut.mockImplementation(async (photo: Blob) =>
      (await photo.text()) === 'selfie' ? undefined : free(),
    )
    await db.garments.bulkAdd([piece('selfie'), piece('tshirt')])
    await cutOutOldPhotos()
    await cutOutOldPhotos()
    expect(cut).toHaveBeenCalledTimes(2)
    expect(await cutouts()).toEqual(['tshirt'])
  })

  it('überschreibt keine Änderung von zwischendurch und versucht es später wieder', async () => {
    await db.garments.add(piece('hemd'))
    cut.mockImplementationOnce(async () => {
      const current = (await db.garments.get('hemd'))!
      await saveGarment({ ...current, name: 'Lieblingshemd' }, current)
      return free()
    })
    await cutOutOldPhotos()
    expect(await cutouts()).toEqual([])
    await cutOutOldPhotos()
    expect(await cutouts()).toEqual(['hemd'])
    expect((await db.garments.get('hemd'))!.name).toBe('Lieblingshemd')
  })

  it('wartet, solange ein Stück im Editor offen ist', async () => {
    await db.garments.add(piece('hemd'))
    const close = holdPhotoJob('hemd')
    const done = cutOutOldPhotos()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(cut).not.toHaveBeenCalled()
    close()
    await done
    expect(await cutouts()).toEqual(['hemd'])
  })

  it('läuft auch ohne lokale Merkliste durch', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => '{kaputt',
      setItem: () => {
        throw new Error('voll')
      },
    })
    await db.garments.bulkAdd([piece('a'), piece('b')])
    await cutOutOldPhotos()
    expect(await cutouts()).toEqual(['a', 'b'])
  })
})
