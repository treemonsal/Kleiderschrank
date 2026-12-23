import { useEffect, useRef } from 'react'

/** A swipe from the left edge goes back, as in any iOS app. */
export function useBackSwipe(active: boolean, back: () => void) {
  const latest = useRef(back)
  latest.current = back
  useEffect(() => {
    if (!active) return
    let start: { x: number; y: number } | null = null
    const down = (event: TouchEvent) => {
      const touch = event.touches[0]
      start =
        event.touches.length === 1 && touch.clientX < 28
          ? { x: touch.clientX, y: touch.clientY }
          : null
    }
    const up = (event: TouchEvent) => {
      const touch = event.changedTouches[0]
      if (!start || !touch) return
      const dx = touch.clientX - start.x
      const dy = Math.abs(touch.clientY - start.y)
      start = null
      if (dx > 70 && dy < dx / 2 && !document.querySelector('dialog[open]'))
        latest.current()
    }
    window.addEventListener('touchstart', down, { passive: true })
    window.addEventListener('touchend', up)
    return () => {
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchend', up)
    }
  }, [active])
}
