import { laterThan } from './calendar'
import type { BackupReminderState } from './outfit-model'
import { db } from './db'
/** Remembers the last export; the journal shows its date. */
export async function updateBackupReminder(
  patch: Partial<BackupReminderState>,
  database = db,
): Promise<void> {
  await database.transaction('rw', database.preferences, async () => {
    const current = await database.preferences.get('personal')
    await database.preferences.put({
      ...current,
      id: 'personal',
      styles: current?.styles ?? [],
      colors: current?.colors ?? [],
      updatedAt: current?.updatedAt ?? '1970-01-01T00:00:00.000Z',
      backupReminder: {
        firstSeenAt: new Date().toISOString(),
        ...current?.backupReminder,
        ...patch,
        updatedAt: laterThan(
          current?.backupReminder?.updatedAt ??
            current?.backupReminder?.firstSeenAt,
        ),
      },
    })
  })
}
