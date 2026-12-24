import { laterThan } from './calendar'
import { db, sortedGarments, updatePreferences, readPreferences } from './db'
import {
  parseShoppingPreferences,
  shoppingOptions,
  type ShoppingData,
  type ShoppingPreferences,
} from './shopping-model'
export async function readShoppingData(database = db): Promise<ShoppingData> {
  return database.transaction(
    'r',
    [
      database.garments,
      database.preferences,
      database.feedback,
      database.outfits,
      database.calendar,
      database.photoJobs,
    ],
    async () => ({
      garments: await sortedGarments(database),
      preferences: await readPreferences(database),
      feedback: await database.feedback.toArray(),
      outfits: await database.outfits.toArray(),
      calendar: await database.calendar.toArray(),
    }),
  )
}
export async function saveShoppingPreferences(
  patch: Partial<Pick<ShoppingPreferences, 'maxPriceCHF' | 'assortment'>>,
  database = db,
) {
  await database.transaction('rw', database.preferences, async () => {
    const current = await readPreferences(database)
    const shopping = parseShoppingPreferences({
      ...shoppingOptions(current),
      ...patch,
      updatedAt: laterThan(current.updatedAt),
    })
    await updatePreferences({ shopping }, database)
  })
}
