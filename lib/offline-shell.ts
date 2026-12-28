import { isDemoMode } from "@/lib/demo-mode"

const PREFIX = "unwise-app-"
/** Must match the list in public/sw.js. */
const PAGES = [
  "/", "/login", "/groups", "/friends", "/search", "/profile", "/groups/create", "/groups/shell", "/groups/shell/settings", "/groups/shell/tab",
  "/expenses/add", "/expenses/edit", "/expenses/shell", "/expenses/shell/history",
]
/** Checking for a new version costs a request, so not every time the app comes to the front. */
const CHECK_EVERY = 10 * 60 * 1000

/** Saved with the pages, or the app on the phone would run without it. */
let policy: string | null = null

const load = async (path: string) => {
  const response = await fetch(path, { cache: "no-store", credentials: "same-origin" })
  if (!response.ok || response.redirected) throw new Error(`${path} answered with ${response.status}`)
  policy = response.headers.get("Content-Security-Policy")
  return response.text()
}
/** The server sends the page's data in pieces, and the name of a file can be cut in two. */
const joinPieces = (html: string) => html.replace(/"\]\)<\/script><script[^>]*>self\.__next_f\.push\(\[1,"/g, "")
const versionOf = (html: string) => /\\"b\\":\\"([^"\\]+)/.exec(joinPieces(html))?.[1]
const filesIn = (text: string) => [...joinPieces(text).matchAll(/\/?(?:_next\/)?(static\/(?:chunks|css|media)\/[^"'\\\s)]+\.[a-z0-9]+)/g)].map((match) => `/_next/${match[1]}`)

/**
 * Puts the newest version of the app on the phone, for the next time it is opened. The old version
 * stays until the new one is complete, because half a version would not start.
 */
const update = async () => {
  const start = await load("/")
  const version = versionOf(start)
  if (!version) return
  const name = PREFIX + version
  const names = (await caches.keys()).filter((key) => key.startsWith(PREFIX))
  const isComplete = names.includes(name) && !!(await (await caches.open(name)).match("/complete"))
  if (!isComplete) {
    const cache = await caches.open(name)
    try {
      const pages = [start, ...await Promise.all(PAGES.slice(1).map(load))]
      // A release in the middle of this would mix two versions.
      if (pages.some((html) => versionOf(html) !== version)) throw new Error("The version changed")
      const files = [...new Set(pages.flatMap(filesIn))]
      await cache.addAll(files)
      // Style sheets name the fonts.
      const styles = await Promise.all(files.filter((file) => file.endsWith(".css")).map(async (file) => (await cache.match(file))!.text()))
      await cache.addAll([...new Set(styles.flatMap(filesIn))].filter((file) => !files.includes(file)))
      await Promise.all(pages.map((html, i) => cache.put(PAGES[i], new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", ...(policy && { "Content-Security-Policy": policy }) } }))))
      await cache.put("/complete", new Response("yes"))
    } catch (error) {
      await caches.delete(name)
      throw error
    }
  }
  await Promise.all(names.filter((key) => key !== name).map((key) => caches.delete(key)))
}

/** Tells the service worker that the saved version works, so that it keeps using it. */
export const reportStart = () => {
  if ("caches" in window) caches.delete("unwise-starts").catch(() => {})
}

let lastCheck = 0
let isUpdating = false
/** Does nothing where the browser cannot do it, for example in some private windows. */
export const keepAppOnPhone = async () => {
  if (!("serviceWorker" in navigator) || !("caches" in window) || isDemoMode() || isUpdating || !navigator.onLine || Date.now() - lastCheck < CHECK_EVERY) return
  isUpdating = true
  try {
    await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
    await update()
    lastCheck = Date.now()
  } catch (error) {
    // The app works without this. It is tried again the next time.
    console.warn("Could not save the app for offline use:", error)
  } finally {
    isUpdating = false
  }
}
