import app from "./.open-next/worker.js"
import sizes from "./.open-next/film-sizes.json"

/**
 * Cloudflare answers every request for a file with the whole file. iPhones play no video from such a
 * server, and Chrome cannot jump or loop in one, so partial requests for the films are answered here.
 */
const film = async (request, env) => {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") ?? "") ?? []
  if (request.method !== "GET" || !(from || to)) return env.ASSETS.fetch(request)

  // Without the other headers, which could turn the answer into "not modified".
  const file = await env.ASSETS.fetch(new Request(request.url))
  const size = sizes[new URL(request.url).pathname]
  const wanted = request.headers.get("If-Range")
  if (file.status !== 200 || !size || (wanted && wanted !== file.headers.get("ETag"))) return file

  const start = from ? Number(from) : Math.max(0, size - Number(to))
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1
  const headers = new Headers(file.headers)
  headers.set("Accept-Ranges", "bytes")
  if (start > end) {
    await file.body.cancel()
    headers.set("Content-Range", `bytes */${size}`)
    headers.delete("Content-Length")
    return new Response(null, { status: 416, headers })
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`)
  headers.set("Content-Length", String(end - start + 1))
  // The usual case, and passed on without touching it.
  if (start === 0 && end === size - 1) return new Response(file.body, { status: 206, headers })

  const { readable, writable } = new FixedLengthStream(end - start + 1)
  const copy = async () => {
    const writer = writable.getWriter()
    let at = 0
    for await (const piece of file.body) {
      const part = piece.subarray(Math.max(0, start - at), Math.max(0, end + 1 - at))
      at += piece.length
      if (part.length) await writer.write(part)
      if (at > end) break
    }
    await writer.close()
  }
  // A player that has enough hangs up in the middle.
  copy().catch(() => {})
  return new Response(readable, { status: 206, headers })
}

export default {
  ...app,
  fetch: (request, env, context) => new URL(request.url).pathname.startsWith("/film/") ? film(request, env) : app.fetch(request, env, context),
}
