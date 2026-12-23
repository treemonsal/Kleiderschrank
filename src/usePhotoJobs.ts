import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from './db'
import { isUnsorted, photoState, type PhotoState } from './photo-plan'

/** Pieces the free AI is still busy with, and those without a category. */
export function usePhotoJobs(online: boolean) {
  const jobs = useLiveQuery(
    () => db.photoJobs.toArray().catch(() => []),
    [],
    [],
  )
  return useMemo(
    () => ({
      states: new Map<string, PhotoState>(
        jobs.map((job) => [job.id, photoState(job, Date.now(), online)]),
      ),
      unsorted: new Set(jobs.filter(isUnsorted).map((job) => job.id)),
    }),
    [jobs, online],
  )
}
