import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { AIProviderError } from '../src/ai-errors'
import type { PhotoAttributes } from '../src/cloud-ai'
import {
  addGarments,
  attachCutout,
  deleteGarment,
  saveGarment,
  sortedGarments,
  undoAddedGarment,
  WardrobeDatabase,
} from '../src/db'
import type { GarmentDraft } from '../src/model'
import {
  afterPhotoFailure,
  applyPhotoPart,
  countPhotoTry,
  dropPhotoJobs,
  duePhotoSteps,
  openAfterRun,
  PhotoPause,
  photoStepFailed,
} from '../src/photo-jobs'
import {
  AUTO_FIELDS,
  defaultName,
  MAX_PHOTO_TRIES,
  photoState,
  type PhotoPlan,
} from '../src/photo-plan'
import { PhotoRun } from '../src/photo-run'

const draft: GarmentDraft = {
  name: 'Oberteil',
  category: 'Oberteile',
  color: '',
  brand: '',
  seasons: [],
  styles: [],
  notes: '',
  favorite: false,
  photo: new Blob(['foto'], { type: 'image/jpeg' }),
}
const all: PhotoPlan = {
  steps: ['attributes', 'cutout'],
  open: [...AUTO_FIELDS],
}
const found: PhotoAttributes = {
  name: 'Schwarze Jeans',
  category: 'Hosen',
  color: 'Schwarz',
  brand: 'Levi’s',
  seasons: ['Winter'],
  styles: ['Casual'],
  notes: '',
  warmth: 2,
}
const cutout = new Blob(['frei'], { type: 'image/png' })
let open: WardrobeDatabase[] = []
function fresh() {
  const db = new WardrobeDatabase(`jobs-${crypto.randomUUID()}`)
  open.push(db)
  return db
}
async function saved(plan = all, change: Partial<GarmentDraft> = {}) {
  const db = fresh()
  const id = await saveGarment({ ...draft, ...change }, undefined, db, plan)
  const job = (await db.photoJobs.get(id))!
  return { db, id, revision: job?.revision }
}
afterEach(async () => {
  for (const db of open) {
    db.close()
    await Dexie.delete(db.name)
  }
  open = []
})

describe('Vorgabename', () => {
  it('beugt Farbe und Kategorie richtig', () => {
    expect(defaultName({ category: 'Hosen', color: 'Schwarz' })).toBe(
      'Schwarze Hose',
    )
    expect(defaultName({ category: 'Kleider', color: 'Rosa' })).toBe(
      'Rosa Kleid',
    )
    expect(defaultName({ category: 'Oberteile', color: 'Beige' })).toBe(
      'Beiges Oberteil',
    )
    expect(defaultName({ category: 'Schuhe', color: 'Beige' })).toBe(
      'Beige Schuhe',
    )
    expect(defaultName({ category: 'Accessoires', color: '' })).toBe(
      'Accessoire',
    )
  })
})

describe('Ergebnisse nach dem Speichern', () => {
  it('füllt nach, behält das Original und schliesst den Auftrag', async () => {
    const { db, id, revision } = await saved()
    expect(await sortedGarments(db)).toEqual([])
    await applyPhotoPart(id, revision, { attributes: found }, db)
    expect(await db.photoJobs.count()).toBe(1)
    await applyPhotoPart(id, revision, { cutout }, db)
    const item = (await db.garments.get(id))!
    expect(item).toMatchObject(found)
    expect(item.photo?.type).toBe('image/jpeg')
    expect(item.cutout?.type).toBe('image/png')
    expect(await db.photoJobs.count()).toBe(0)
    expect(await sortedGarments(db)).toHaveLength(1)
  })

  it('überschreibt nie, was der Mensch gesetzt oder später geändert hat', async () => {
    const { db, id, revision } = await saved(
      { ...all, open: AUTO_FIELDS.filter((key) => key !== 'name') },
      { name: 'Lieblingshose' },
    )
    // A favourite tap in between must not throw the work away.
    await db.garments.update(id, { favorite: true, brand: 'Weekday' })
    await applyPhotoPart(id, revision, { attributes: found }, db)
    expect(await db.garments.get(id)).toMatchObject({
      name: 'Lieblingshose',
      brand: 'Weekday',
      favorite: true,
      category: 'Hosen',
      color: 'Schwarz',
    })
  })

  it('verwirft Ergebnisse eines ersetzten Fotos oder alten Auftrags', async () => {
    const { db, id, revision } = await saved()
    const item = (await db.garments.get(id))!
    await saveGarment(
      { ...item, photo: new Blob(['anderes foto'], { type: 'image/jpeg' }) },
      item,
      db,
      all,
    )
    const next = (await db.photoJobs.get(id))!
    expect(next.revision).not.toBe(revision)
    expect(await applyPhotoPart(id, revision, { cutout }, db)).toBe(false)
    expect((await db.garments.get(id))!.cutout).toBeUndefined()
  })

  it('behält beim Bearbeiten desselben Fotos den laufenden Auftrag', async () => {
    const { db, id, revision } = await saved()
    const item = (await db.garments.get(id))!
    await saveGarment({ ...item, color: 'Rot' }, item, db, {
      ...all,
      open: AUTO_FIELDS.filter((key) => key !== 'color'),
    })
    await applyPhotoPart(id, revision, { attributes: found }, db)
    expect(await db.garments.get(id)).toMatchObject({
      color: 'Rot',
      category: 'Hosen',
    })
  })

  it('ändert die Kategorie nicht mehr, wenn das Stück in einem Outfit steckt', async () => {
    const { db, id, revision } = await saved()
    await db.outfits.put({ id: 'o', garmentIds: [id], updatedAt: 'x' } as never)
    await applyPhotoPart(id, revision, { attributes: found }, db)
    expect(await db.garments.get(id)).toMatchObject({
      category: 'Oberteile',
      name: 'Schwarze Jeans',
    })
  })

  it('beendet den Auftrag, wenn von Hand freigestellt, zurückgenommen oder gelöscht wird', async () => {
    const plan: PhotoPlan = { steps: ['cutout'], open: [] }
    const a = await saved(plan)
    const item = (await a.db.garments.get(a.id))!
    await attachCutout(a.id, item.updatedAt, cutout, a.db)
    expect(await a.db.photoJobs.count()).toBe(0)
    const b = await saved(plan)
    await undoAddedGarment(b.id, b.db)
    expect(await b.db.photoJobs.count()).toBe(0)
    const c = await saved(plan)
    await deleteGarment(c.id, c.db)
    expect(await c.db.photoJobs.count()).toBe(0)
  })
})

describe('Fehler und Wiederaufnahme', () => {
  it('unterscheidet Verbindung, Kontingent, Pause, Störung und Unbrauchbares', () => {
    const now = 1_000_000
    expect(afterPhotoFailure(new TypeError('Load failed'), 1, now)).toEqual({
      waitUntil: now + 5_000,
      tries: 0,
    })
    expect(
      afterPhotoFailure(new AIProviderError('limit', now + 99), 1, now),
    ).toEqual({ waitUntil: now + 99, tries: 0 })
    expect(afterPhotoFailure(new PhotoPause(now + 7), 2, now)).toEqual({
      waitUntil: now + 7,
      tries: 2,
    })
    expect(afterPhotoFailure(new AIProviderError('busy'), 1, now)).toEqual({
      waitUntil: now + 600_000,
      tries: 1,
    })
    for (const kind of ['invalid', 'access'] as const)
      expect(afterPhotoFailure(new AIProviderError(kind), 1)).toBeUndefined()
  })

  it('gibt nach begrenzten Versuchen auf und bittet um die Kategorie', async () => {
    const { db, id, revision } = await saved({ ...all, steps: ['attributes'] })
    const busy = new AIProviderError('busy')
    for (let count = 1; count <= MAX_PHOTO_TRIES; count++) {
      const job = (await db.photoJobs.get(id))!
      expect(job.steps).toEqual(['attributes'])
      await countPhotoTry(id, revision, 'attributes', db)
      await photoStepFailed(id, revision, 'attributes', busy, db)
    }
    const job = (await db.photoJobs.get(id))!
    expect(job).toMatchObject({ steps: [], check: true })
    expect(photoState(job)).toBe('check')
    expect(await sortedGarments(db)).toEqual([])
    // Saving in the editor confirms the category.
    const item = (await db.garments.get(id))!
    await saveGarment(item, item, db)
    expect(await sortedGarments(db)).toHaveLength(1)
  })

  it('findet offene Schritte nach einem Neustart wieder und wartet Pausen ab', async () => {
    const { db, id, revision } = await saved()
    await applyPhotoPart(id, revision, { attributes: found }, db)
    db.close()
    const again = new WardrobeDatabase(db.name)
    open.push(again)
    expect(await duePhotoSteps(id, again)).toMatchObject({
      revision,
      steps: ['cutout'],
    })
    await again.photoJobs.update(id, { waitUntil: Date.now() + 60_000 })
    expect(await duePhotoSteps(id, again)).toBeUndefined()
  })

  it('sendet nach dem Widerruf nichts mehr', async () => {
    const { db, id } = await saved()
    await dropPhotoJobs(db)
    expect(await duePhotoSteps(id, db)).toBeUndefined()
    expect(await db.photoJobs.get(id)).toMatchObject({ steps: [], check: true })
    expect(await db.garments.count()).toBe(1)
  })
})

describe('Zeitlimit', () => {
  it('lässt nach dem Zeitlimit auch den Schritt offen, der noch wartete', () => {
    const run = new PhotoRun(['attributes', 'cutout'])
    run.push({ attributes: found })
    run.fail(run.steps, new AIProviderError('timeout'))
    run.abort('timeout')
    expect(openAfterRun(run)).toEqual(['cutout'])
  })
  it('lässt nach einem bewussten Abbruch nichts offen', () => {
    const run = new PhotoRun(['attributes', 'cutout'])
    run.abort('skipped')
    expect(openAfterRun(run)).toEqual([])
  })
})

describe('Stapel und Migration', () => {
  it('speichert alle Stücke mit Aufträgen oder keines', async () => {
    const db = fresh()
    const ids = await addGarments(
      [
        { draft, plan: all },
        { draft, plan: { ...all, steps: [] } },
      ],
      db,
    )
    expect(ids).toHaveLength(2)
    expect((await db.photoJobs.toArray()).map((job) => job.id)).toEqual([
      ids[0],
    ])
    await expect(
      addGarments([{ draft }, { draft: { ...draft, name: ' ' } }], db),
    ).rejects.toThrow()
    expect(await db.garments.count()).toBe(2)
  })

  it('übernimmt eine Datenbank der Version 7 unverändert', async () => {
    const name = `jobs-${crypto.randomUUID()}`
    const old = new Dexie(name)
    old.version(7).stores({
      garments: 'id, category, updatedAt',
      outfits: 'id, updatedAt, *garmentIds',
      feedback: 'id, updatedAt, *garmentIds',
      preferences: 'id',
      calendar: 'id, day, outfitId, status, updatedAt',
      weather: 'id',
      chat: 'id, updatedAt',
      syncState: 'id',
    })
    const item = { ...draft, id: 'alt', createdAt: 'a', updatedAt: 'a' }
    await old.table('garments').put(item)
    old.close()
    const db = new WardrobeDatabase(name)
    open.push(db)
    expect(await db.garments.get('alt')).toMatchObject({ name: 'Oberteil' })
    expect(await db.photoJobs.count()).toBe(0)
  })
})
