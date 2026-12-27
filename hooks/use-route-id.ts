import { useSyncExternalStore } from "react"

const never = () => () => {}

/**
 * The part of the address that names a group or a bill. A page that was opened from the phone was
 * made for "shell", and the address says which one it really is.
 */
export const useRouteId = (id: string, position = 2) =>
  useSyncExternalStore(never, () => (id === "shell" ? decodeURIComponent(window.location.pathname.split("/")[position] ?? "") : id), () => id)
