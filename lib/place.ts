/**
 * Where someone was on a page, kept with its entry in the browser's history: Back shows it again, and
 * opening the page anew starts from the top.
 */
export const savedPlace = <T>(key: string): T | undefined =>
  typeof window === "undefined" ? undefined : window.history.state?.[key]

export const savePlace = (key: string, value: unknown) =>
  // What the router keeps there has to stay.
  window.history.replaceState({ ...window.history.state, [key]: value }, "")
