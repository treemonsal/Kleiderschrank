import { useEffect, useRef, useState } from 'react'
import { carriesImage, imagesFromDrop, imagesFromPaste } from './image-drop'

/**
 * Images dragged in from another window or pasted, anywhere in the app.
 * Returns whether something is being dragged over the window right now.
 */
export function useImageDrop(
  receive: (files: File[]) => void,
  fail: (error: unknown) => void,
): boolean {
  const [dragging, setDragging] = useState(false)
  const latest = useRef({ receive, fail })
  latest.current = { receive, fail }
  useEffect(() => {
    const take = (files: File[]) => {
      if (files.length) latest.current.receive(files)
    }
    const over = (event: DragEvent) => {
      if (!carriesImage(event.dataTransfer)) return
      // Never let the browser leave the app to show a dropped image.
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      setDragging(true)
    }
    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) setDragging(false)
    }
    const drop = (event: DragEvent) => {
      setDragging(false)
      if (!event.dataTransfer || !carriesImage(event.dataTransfer)) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable]')) return
      event.preventDefault()
      imagesFromDrop(event.dataTransfer).then(take, (error: unknown) =>
        latest.current.fail(error),
      )
    }
    const paste = (event: ClipboardEvent) => {
      const files = imagesFromPaste(event.clipboardData)
      if (!files.length) return
      event.preventDefault()
      take(files)
    }
    window.addEventListener('dragenter', over)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('dragenter', over)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [])
  return dragging
}
