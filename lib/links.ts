export type LinkKind = "j" | "f"

export interface SharedLink {
  /** "j" joins a group, "f" adds a friend. */
  kind: LinkKind
  code: string
}

const PATH = /^\/([jf])\/([A-Z2-7]{16})(\/|$)/

export const linkUrl = ({ kind, code }: SharedLink) => `${window.location.origin}/${kind}/${code}`

/** Reads a scanned code. Null when it is not one of ours. */
export const parseLink = (text: string): SharedLink | null => {
  try {
    const url = new URL(text)
    const match = url.host === window.location.host && PATH.exec(url.pathname)
    return match ? { kind: match[1] as LinkKind, code: match[2] } : null
  } catch {
    return null
  }
}

let agreed: string | null = null
/**
 * Remembers a tap on "Join" until the next page. Anyone can send a link straight to that page, so
 * without this tap it has to ask first.
 */
export const agreedInvite = {
  set: (code: string) => { agreed = code },
  take: (code: string) => {
    const isAgreed = agreed === code
    agreed = null
    return isAgreed
  },
}

const PENDING = "unwise-pending-invite"
const USED = "unwise-used-invites"

/** An invite to come back to after signing in, which can go through Google and other pages. */
export const pendingInvite = {
  get: () => {
    try {
      const path = localStorage.getItem(PENDING)
      return path && PATH.test(path) ? path : null
    } catch {
      return null
    }
  },
  set: (path: string | null) => {
    try {
      if (path) localStorage.setItem(PENDING, path)
      else localStorage.removeItem(PENDING)
    } catch {
      // Private windows can refuse storage. The link has to be opened again after signing in.
    }
  },
}

/**
 * An app installed from an invite opens on that invite every time, but it only counts once for
 * each account. Two people can share a phone.
 */
export const usedInvites = {
  has: (code: string, userId: string) => {
    try {
      const used = (localStorage.getItem(USED) ?? "").split(",")
      // workaround: older versions stored only the code; remove when nobody has those entries (2027-06).
      return used.includes(`${code}:${userId}`) || used.includes(code)
    } catch {
      return false
    }
  },
  add: (code: string, userId: string) => {
    const entry = `${code}:${userId}`
    try {
      localStorage.setItem(USED, [entry, ...(localStorage.getItem(USED) ?? "").split(",").filter((e) => e && e !== entry)].slice(0, 20).join())
    } catch {
      // The invite is followed again next time, which changes nothing.
    }
  },
}
