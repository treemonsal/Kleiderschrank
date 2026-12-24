import { useState } from 'react'
import { storageError } from './db'

/** One saving step at a time: blocks the buttons and shows what went wrong. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  /** With `failure`, an error's own message comes first. */
  async function run(
    action: () => Promise<unknown>,
    failure?: string,
  ): Promise<void> {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(
        !failure
          ? storageError(caught)
          : caught instanceof Error
            ? caught.message
            : failure,
      )
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}
