import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AIResult, PhotoTask } from '../src/cloud-ai'
import { addGarments, db } from '../src/db'
import type { GarmentDraft } from '../src/model'
import { photoJobSettled, resumePhotoJobs } from '../src/photo-queue'

const sent = vi.hoisted(() => [] as { task: string; photo: Blob }[])
vi.mock('../src/cloud-ai', async (original) => ({
  ...(await original<typeof import('../src/cloud-ai')>()),
  readAIConnection: () => ({
    mode: 'community',
    url: 'https://example.invalid',
    code: '',
    enabled: true,
  }),
  analyzePhoto: async (
    photo: Blob,
    _connection: unknown,
    _signal: AbortSignal,
    task: PhotoTask,
  ): Promise<AIResult> => {
    sent.push({ task, photo })
    return {
      warnings: [],
      ...(task === 'attributes'
        ? {
            attributes: {
              name: 'Schwarze Jeans',
              category: 'Hosen',
              color: 'Schwarz',
              brand: '',
              seasons: [],
              styles: [],
              notes: '',
            },
          }
        : { cutout: new Blob(['frei'], { type: 'image/png' }) }),
    }
  },
}))

const draft = (photo: string): GarmentDraft => ({
  name: 'Oberteil',
  category: 'Oberteile',
  color: '',
  brand: '',
  seasons: [],
  styles: [],
  notes: '',
  favorite: false,
  photo: new Blob([photo], { type: 'image/jpeg' }),
})
const plan = {
  steps: ['attributes' as const, 'cutout' as const],
  open: ['name' as const, 'category' as const, 'color' as const],
}

describe('Offene Fotos im Hintergrund', () => {
  beforeEach(async () => {
    sent.length = 0
    await db.garments.clear()
    await db.photoJobs.clear()
  })
  afterEach(() => vi.restoreAllMocks())

  it('schickt nie das gespeicherte Foto selbst, sondern eine Kopie im Speicher', async () => {
    const [id] = await addGarments([{ draft: draft('foto'), plan }])
    const read = vi.spyOn(Blob.prototype, 'arrayBuffer')
    await photoJobSettled(id)
    const stored = read.mock.contexts[0]
    expect(sent.map(({ task }) => task).sort()).toEqual([
      'attributes',
      'cutout',
    ])
    for (const { photo } of sent) {
      expect(photo).not.toBe(stored)
      expect(await photo.text()).toBe('foto')
      expect(photo.type).toBe('image/jpeg')
    }
    const piece = await db.garments.get(id)
    expect(piece).toMatchObject({ name: 'Schwarze Jeans', category: 'Hosen' })
    expect(piece?.cutout).toBeTruthy()
    expect(await db.photoJobs.count()).toBe(0)
  })

  it('ein unlesbares Foto hält die Stücke dahinter nicht auf', async () => {
    const [broken, fine] = await addGarments([
      { draft: draft('kaputt!'), plan },
      { draft: draft('gut'), plan },
    ])
    const read = Blob.prototype.arrayBuffer
    vi.spyOn(Blob.prototype, 'arrayBuffer').mockImplementation(function (
      this: Blob,
    ) {
      return this.size === 'kaputt!'.length
        ? Promise.reject(new DOMException('gone', 'NotReadableError'))
        : read.call(this)
    })
    await resumePhotoJobs()
    await photoJobSettled(fine)
    expect((await db.garments.get(fine))?.name).toBe('Schwarze Jeans')
    // Still open, so the next start tries it again.
    expect((await db.photoJobs.get(broken))?.steps).toHaveLength(2)
  })
})
