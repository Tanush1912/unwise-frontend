// Opens the app from the phone, so that it starts at once and without a connection. The pages and
// scripts are put there by lib/offline-shell.ts, a whole version at a time. This file only reads.

/** One page stands for all groups or bills. It finds out from the address which one to show. */
const PAGES = [
  [/^\/$/, "/"],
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

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== self.location.origin) return
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(url.pathname).then((saved) => saved ?? fetch(request)))
  } else if (request.mode === "navigate") {
    const page = PAGES.find(([pattern]) => pattern.test(url.pathname))?.[1]
    event.respondWith(
      (page ? caches.match(page) : Promise.resolve())
        .then((saved) => saved ?? fetch(request))
        .catch(() => new Response(NO_CONNECTION, { headers: { "Content-Type": "text/html" } }))
    )
  }
})
