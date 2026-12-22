import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDatabaseBackup, parseFullBackup } from '../src/backup'
import { deleteGarment, saveGarment, WardrobeDatabase } from '../src/db'
import type { GarmentDraft } from '../src/model'
import { DEFAULT_OUTFIT_OPTIONS } from '../src/outfit-model'
import { SYNC_FILE, syncWithDrive } from '../src/sync'
import { FakeDrive } from './fixtures/fake-drive'

// Photo decoding needs a browser; here every non-empty photo decodes.
class FakeImage {
  naturalWidth = 1
  naturalHeight = 1
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_: string) {
    queueMicrotask(() => this.onload?.())
  }
}
// Exporting photos needs a browser's FileReader; a tiny stand-in does.
class FakeReader {
  result = ''
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`
      this.onload?.()
    })
  }
}
const draft = (name: string, category: GarmentDraft['category']) =>
  ({
    name,
    category,
    color: 'Blau',
    brand: '',
    seasons: [],
    styles: [],
    notes: '',
    favorite: false,
  }) as GarmentDraft

let devices: WardrobeDatabase[] = []
const device = () => {
  const database = new WardrobeDatabase(`sync-${crypto.randomUUID()}`)
  devices.push(database)
  return database
}
beforeEach(() => {
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('FileReader', FakeReader)
})
afterEach(async () => {
  vi.unstubAllGlobals()
  for (const database of devices) {
    database.close()
    await Dexie.delete(database.name)
  }
  devices = []
})
const names = async (database: WardrobeDatabase) =>
  (await database.garments.toArray()).map((item) => item.name).sort()
async function wardrobe(database: WardrobeDatabase) {
  const shirt = await saveGarment(
    draft('Hemd', 'Oberteile'),
    undefined,
    database,
  )
  const pants = await saveGarment(draft('Hose', 'Hosen'), undefined, database)
  const shoes = await saveGarment(draft('Schuh', 'Schuhe'), undefined, database)
  return [shirt, pants, shoes]
}
const sync = (drive: FakeDrive, database: WardrobeDatabase) =>
  syncWithDrive(drive.token, 'acc', database, drive.fetch)

describe('Gelöschte Stücke im Gesprächsverlauf', () => {
  const chat = (ids: string[], updatedAt: string) => ({
    id: 'stylist' as const,
    revision: crypto.randomUUID(),
    updatedAt,
    messages: [
      {
        id: crypto.randomUUID(),
        role: 'user' as const,
        text: 'Was passt?',
        createdAt: updatedAt,
      },
      {
        id: crypto.randomUUID(),
        role: 'assistant' as const,
        text: 'Diese Kombination.',
        createdAt: updatedAt,
        look: { garmentIds: ids, options: DEFAULT_OUTFIT_OPTIONS },
      },
    ],
  })
  const later = (ms: number) => new Date(Date.now() + ms).toISOString()

  it('blockieren weder den Abgleich noch die Sicherung', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    const ids = await wardrobe(phone)
    await sync(drive, phone)
    await sync(drive, computer)
    // The phone talks about the shirt while the computer deletes it.
    await phone.chat.put(chat(ids, later(1000)))
    await deleteGarment(ids[0], computer)
    await sync(drive, computer)
    await sync(drive, phone)
    expect(await phone.garments.get(ids[0])).toBeUndefined()
    const messages = (await phone.chat.get('stylist'))!.messages
    expect(messages).toHaveLength(2)
    expect(messages[1].look).toBeUndefined()
    // Every device can still sync and every backup can be restored.
    await sync(drive, computer)
    await sync(drive, phone)
    for (const each of [phone, computer])
      expect(
        parseFullBackup(await createDatabaseBackup(each)).chat?.messages,
      ).toHaveLength(2)
  })

  it('heilen eine Drive-Kopie, die schon einen verwaisten Vorschlag enthält', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    const ids = await wardrobe(phone)
    await phone.chat.put(chat(ids, later(1000)))
    await sync(drive, phone)
    const file = drive.byName(SYNC_FILE)!
    const document = JSON.parse(new TextDecoder().decode(file.bytes))
    document.chat.messages[1].look.garmentIds[0] = 'gibt-es-nicht'
    file.bytes = new TextEncoder().encode(JSON.stringify(document))
    await sync(drive, computer)
    expect(await names(computer)).toEqual(['Hemd', 'Hose', 'Schuh'])
    expect(
      (await computer.chat.get('stylist'))!.messages[1].look,
    ).toBeUndefined()
  })

  it('eine Sicherung bleibt auch mit verwaistem Vorschlag wiederherstellbar', async () => {
    const phone = device()
    const ids = await wardrobe(phone)
    await phone.chat.put(chat(ids, later(0)))
    await phone.garments.delete(ids[0])
    const restored = parseFullBackup(await createDatabaseBackup(phone))
    expect(restored.garments).toHaveLength(2)
    expect(restored.chat?.messages[1].look).toBeUndefined()
  })
})
