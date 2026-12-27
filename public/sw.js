// Opens the app from the phone, so that it starts at once and without a connection. The pages and
// scripts are put there by lib/offline-shell.ts, a whole version at a time. This file only reads.

/** One page stands for all groups or bills. It finds out from the address which one to show. */
const PAGES = [
  [/^\/$/, "/"],
  [/^\/login$/, "/login"],
  [/^\/groups$/, "/groups"],
  [/^\/friends$/, "/friends"],
  [/^\/search$/, "/search"],
  [/^\/profile$/, "/profile"],
  [/^\/groups\/create$/, "/groups/create"],
  [/^\/groups\/[^/]+$/, "/groups/shell"],
  [/^\/groups\/[^/]+\/settings$/, "/groups/shell/settings"],
  [/^\/groups\/[^/]+\/tab$/, "/groups/shell/tab"],
  [/^\/expenses\/add$/, "/expenses/add"],
  [/^\/expenses\/edit$/, "/expenses/edit"],
  [/^\/expenses\/[^/]+$/, "/expenses/shell"],
  [/^\/expenses\/[^/]+\/history$/, "/expenses/shell/history"],
]

const NO_CONNECTION = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Unwise</title><body style="margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;font:900 24px system-ui;text-align:center;background:#FFD60A">
<p style="margin:0 24px">No connection</p><button onclick="location.reload()" style="font:700 16px system-ui;padding:16px 28px;border:0;border-radius:12px;background:#000;color:#fff">Try again</button>`

/** The app removes this once it has started. */
const STARTS = "unwise-starts"
const MAX_FAILED = 3
const countStart = async () => {
  const cache = await caches.open(STARTS)
  const failed = Number(await (await cache.match("/count"))?.text() ?? 0)
  await cache.put("/count", new Response(String(failed + 1)))
  return failed
}

const openPage = async (request, path) => {
  const page = PAGES.find(([pattern]) => pattern.test(path))?.[1]
  const saved = page && await caches.match(page)
  if (saved && await countStart().catch(() => 0) < MAX_FAILED) return saved
  try {
    const answer = await fetch(request)
    // A saved version that cannot start can also not update itself, so it has to go.
    if (saved && answer.ok) await Promise.all((await caches.keys()).map((key) => caches.delete(key)))
    return answer
  } catch {
    if (saved) return saved
    // An app that was installed from an invite always starts there. Its owner is a member by now.
    if (/^\/[jf]\/[^/]+\/join$/.test(path) && await caches.match("/")) return Response.redirect("/", 302)
    return new Response(NO_CONNECTION, { headers: { "Content-Type": "text/html" } })
  }
}

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== self.location.origin) return
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(url.pathname).then((saved) => saved ?? fetch(request)))
  } else if (request.mode === "navigate") {
    event.respondWith(openPage(request, url.pathname))
  }
})
