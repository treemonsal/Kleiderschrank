import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createDatabaseBackup,
  importFullBackup,
  parseFullBackup,
} from '../src/backup'
import { localDay } from '../src/calendar'
import { markWorn, saveCalendarEntry, undoWorn } from '../src/calendar-db'
import {
  deleteGarment,
  saveGarment,
  saveOutfit,
  updatePreferences,
  WardrobeDatabase,
} from '../src/db'
import type { GarmentDraft } from '../src/model'
import { DEFAULT_OUTFIT_OPTIONS } from '../src/outfit-model'
import { saveShoppingPreferences } from '../src/shopping-db'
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
const sync = (
  drive: FakeDrive,
  database: WardrobeDatabase,
  fetcher = drive.fetch,
) => syncWithDrive(drive.token, 'acc', database, fetcher)
/** Runs `meanwhile` once, right before the first request that matches. */
function interrupt(
  drive: FakeDrive,
  matches: (method: string, url: string) => boolean,
  meanwhile: () => Promise<unknown>,
) {
  let done = false
  return (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    if (!done && matches(init.method ?? 'GET', String(input))) {
      done = true
      await meanwhile()
    }
    return drive.fetch(input, init)
  }) as typeof fetch
}
const upload = (method: string) => method === 'PATCH' || method === 'POST'

describe('Gleichzeitiger Abgleich zweier Geräte', () => {
  it('verliert kein Stück, wenn sich zwei Uploads überholen', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    await wardrobe(phone)
    await sync(drive, phone)
    await sync(drive, computer)
    await saveGarment(draft('Neue Jacke', 'Jacken'), undefined, phone)
    await saveGarment(draft('Neuer Mantel', 'Jacken'), undefined, computer)
    // The phone has read the Drive copy; before it writes, the computer
    // finishes a whole sync of its own.
    await sync(
      drive,
      phone,
      interrupt(drive, upload, () => sync(drive, computer)),
    )
    await sync(drive, computer)
    await sync(drive, phone)
    await sync(drive, computer)
    const all = ['Hemd', 'Hose', 'Neue Jacke', 'Neuer Mantel', 'Schuh']
    expect(await names(phone)).toEqual(all)
    expect(await names(computer)).toEqual(all)
  })

  it('verliert auch nichts, wenn der Upload erst nach der Prüfung überholt wird', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    await wardrobe(phone)
    await sync(drive, phone)
    await sync(drive, computer)
    await saveGarment(draft('Neuer Mantel', 'Jacken'), undefined, computer)
    const old = drive.byName(SYNC_FILE)!.bytes.slice()
    await sync(drive, computer)
    // Another device that never saw the coat overwrites the Drive copy.
    drive.byName(SYNC_FILE)!.bytes = old
    await sync(drive, computer)
    await sync(drive, phone)
    expect(await names(computer)).toContain('Neuer Mantel')
    expect(await names(phone)).toContain('Neuer Mantel')
  })

  it('beginnt neu, wenn während der Fotos ein anderes Gerät fertig wird', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    await wardrobe(phone)
    await sync(drive, phone)
    await sync(drive, computer)
    const jacket = await saveGarment(
      draft('Neue Jacke', 'Jacken'),
      undefined,
      phone,
    )
    await phone.garments.update(jacket, {
      photo: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1])], {
        type: 'image/jpeg',
      }),
    })
    await saveGarment(draft('Neuer Mantel', 'Jacken'), undefined, computer)
    await sync(
      drive,
      phone,
      interrupt(drive, upload, () => sync(drive, computer)),
    )
    const document = JSON.parse(
      new TextDecoder().decode(drive.byName(SYNC_FILE)!.bytes),
    )
    // Nothing is missing in Drive, not even for a moment.
    expect(
      document.garments.map((item: { name: string }) => item.name).sort(),
    ).toEqual(['Hemd', 'Hose', 'Neue Jacke', 'Neuer Mantel', 'Schuh'])
    expect(await names(phone)).toContain('Neuer Mantel')
  })

  it('Gelöschtes bleibt auch nach langer Pause und vielen Uploads gelöscht', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    const [shirt] = await wardrobe(phone)
    await sync(drive, phone)
    await sync(drive, computer)
    await deleteGarment(shirt, phone)
    for (let i = 0; i < 5; i++) {
      await saveGarment(draft(`Neu ${i}`, 'Jacken'), undefined, phone)
      await sync(drive, phone)
    }
    await sync(drive, computer)
    expect(await names(computer)).not.toContain('Hemd')
    await sync(drive, phone)
    expect(await names(phone)).toEqual(await names(computer))
  })

  it('ein abgebrochener Upload lässt Gelöschtes nicht zurückkommen', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    await wardrobe(phone)
    await sync(drive, phone)
    await sync(drive, computer)
    const jacket = await saveGarment(
      draft('Neue Jacke', 'Jacken'),
      undefined,
      computer,
    )
    await sync(drive, computer)
    await saveGarment(draft('Socken', 'Accessoires'), undefined, phone)
    // The phone takes the jacket over, then loses the connection.
    const offline = (async (input, init = {}) => {
      if (upload(init.method ?? 'GET')) throw new TypeError('offline')
      return drive.fetch(input, init)
    }) as typeof fetch
    await expect(sync(drive, phone, offline)).rejects.toThrow('erreichbar')
    expect(await names(phone)).toContain('Neue Jacke')
    await deleteGarment(jacket, phone)
    await sync(drive, phone)
    await sync(drive, computer)
    expect(await names(phone)).not.toContain('Neue Jacke')
    expect(await names(computer)).not.toContain('Neue Jacke')
  })

  it('führt zwei gleichzeitig angelegte Drive-Kopien zusammen', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    await saveGarment(draft('Vom iPhone', 'Jacken'), undefined, phone)
    await saveGarment(draft('Vom Computer', 'Jacken'), undefined, computer)
    // Both sign in for the first time: both find an empty app folder.
    await sync(
      drive,
      phone,
      interrupt(drive, upload, () => sync(drive, computer)),
    )
    for (const each of [phone, computer, phone, computer])
      await sync(drive, each)
    const all = ['Vom Computer', 'Vom iPhone']
    expect(await names(phone)).toEqual(all)
    expect(await names(computer)).toEqual(all)
    expect(
      [...drive.files.values()].filter((file) => file.name === SYNC_FILE),
    ).toHaveLength(1)
  })
})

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

describe('Eigene Entscheidungen überleben den nächsten Abgleich', () => {
  it('„Rückgängig“ nach „Heute getragen“ bleibt zurückgenommen', async () => {
    const drive = new FakeDrive()
    const phone = device()
    const ids = await wardrobe(phone)
    const today = localDay()
    const outfitId = await saveOutfit(ids, DEFAULT_OUTFIT_OPTIONS, phone)
    await saveCalendarEntry(
      { day: today, outfitId, status: 'planned', note: 'Termin' },
      null,
      phone,
    )
    const planned = (await phone.calendar.get(today))!
    const { undo } = await markWorn(
      ids,
      DEFAULT_OUTFIT_OPTIONS,
      today,
      planned.updatedAt,
      phone,
    )
    await sync(drive, phone)
    await undoWorn(undo, phone)
    await sync(drive, phone)
    const entry = await phone.calendar.get(today)
    expect(entry?.status).toBe('planned')
    expect(entry?.note).toBe('Termin')
  })

  it('eine ersetzende Sicherung wird nicht wieder überschrieben', async () => {
    const drive = new FakeDrive()
    const phone = device(),
      computer = device()
    const [shirt] = await wardrobe(phone)
    await updatePreferences({ displayName: 'Vorher' }, phone)
    await saveShoppingPreferences({ maxPriceCHF: 25 }, phone)
    await sync(drive, phone)
    const backup = await createDatabaseBackup(phone)
    const current = (await phone.garments.get(shirt))!
    await saveGarment({ ...current, name: 'Versehen' }, current, phone)
    await saveGarment(draft('Fehlkauf', 'Jacken'), undefined, phone)
    await updatePreferences({ displayName: 'Nachher' }, phone)
    await saveShoppingPreferences({ maxPriceCHF: 100 }, phone)
    await sync(drive, phone)
    await sync(drive, computer)
    await importFullBackup(parseFullBackup(backup), 'replace', phone)
    await sync(drive, phone)
    await sync(drive, computer)
    for (const each of [phone, computer]) {
      expect(await names(each)).toEqual(['Hemd', 'Hose', 'Schuh'])
      const preferences = await each.preferences.get('personal')
      expect(preferences?.displayName).toBe('Vorher')
      expect(preferences?.shopping?.maxPriceCHF).toBe(25)
    }
    // Restoring must still leave valid data behind.
    expect(
      parseFullBackup(await createDatabaseBackup(phone)).garments,
    ).toHaveLength(3)
  })
})
