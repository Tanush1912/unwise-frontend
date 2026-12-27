/** Chrome's own install dialog, which it lets a page open once per event. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>
}

export type InstallWay = "ios-27" | "ios-26" | "ios-18" | "ios-other" | "in-app" | "android"

const SKIPPED = "unwise-install-skipped"

/**
 * How this phone adds a website to its home screen, or null when there is nothing to add: on a
 * computer, or already inside the installed app.
 */
export const installWay = (userAgent: string, isStandalone: boolean, isTouchMac: boolean): InstallWay | null => {
  if (isStandalone) return null
  if (/Android/.test(userAgent)) return "android"
  const isPhone = /iPhone|iPod/.test(userAgent)
  if (!isPhone && !/iPad/.test(userAgent) && !isTouchMac) return null
  // Browsers inside other apps cannot add anything, and Google refuses to sign people in there.
  if (/FBAN|FBAV|Instagram|Line\/|Snapchat|LinkedInApp|TikTok|musical_ly/.test(userAgent) || !/Safari\//.test(userAgent)) return "in-app"
  if (!isPhone || /CriOS|FxiOS|EdgiOS|OPT\/|DuckDuckGo/.test(userAgent)) return "ios-other"
  // Apple moved the button twice. The iOS version in here has been stuck at 18 since iOS 26, so
  // Safari's own version has to tell.
  const version = Number(/Version\/(\d+)/.exec(userAgent)?.[1] ?? 0)
  return version >= 27 ? "ios-27" : version === 26 ? "ios-26" : "ios-18"
}

export const detectInstallWay = () => {
  try {
    if (localStorage.getItem(SKIPPED) === "1") return null
  } catch {
    // Private windows can refuse storage. The guide is shown again.
  }
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  // iPads call themselves Macs, but no Mac has a touch screen.
  const isTouchMac = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1
  return installWay(navigator.userAgent, isStandalone, isTouchMac)
}

export const skipInstall = () => {
  try {
    localStorage.setItem(SKIPPED, "1")
  } catch {
    // It is skipped until the page is opened again.
  }
}

let promptEvent: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

if (typeof window !== "undefined") {
  // Fires once and early, so it is caught here instead of in a component that may load later.
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault()
    promptEvent = event as InstallPromptEvent
    listeners.forEach((notify) => notify())
  })
}

export const installPrompt = {
  subscribe: (notify: () => void) => {
    listeners.add(notify)
    return () => { listeners.delete(notify) }
  },
  isReady: () => promptEvent !== null,
  open: async () => {
    const event = promptEvent
    promptEvent = null
    listeners.forEach((notify) => notify())
    return (await event?.prompt())?.outcome === "accepted"
  },
}
