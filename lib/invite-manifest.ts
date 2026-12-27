import manifest from "@/public/manifest.json"
import type { LinkKind } from "@/lib/links"

/** The normal app, except that it opens on the invite, which is how the invite survives installing. */
export const inviteManifest = (kind: LinkKind, code: string, guestId: string | null) =>
  Response.json({
    ...manifest,
    start_url: `/${kind}/${encodeURIComponent(code)}/join${guestId ? `?me=${encodeURIComponent(guestId)}` : ""}`,
  }, { headers: { "Content-Type": "application/manifest+json" } })
