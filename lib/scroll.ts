import { TouchEvent } from "react"

/**
 * For sheets and dialogs. The lock on the page behind them cancels a touch that starts with a small move
 * down at the top of a list, and an iPhone then ignores the rest of it. A list that can scroll does not
 * need the lock, because overscroll-contain keeps the page still.
 */
export const keepFromLock = (event: TouchEvent) => {
  for (let el = event.target as Element | null; el; el = el.parentElement) {
    const { overflowY, overscrollBehaviorY } = getComputedStyle(el)
    if (/auto|scroll/.test(overflowY) && overscrollBehaviorY === "contain" && el.scrollHeight > el.clientHeight + 1) return event.stopPropagation()
    if (el === event.currentTarget) return
  }
}
