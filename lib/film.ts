import { pendingInvite } from "@/lib/links"

/**
 * Where the videos are, in the order to try. The store delivers from close by. The site has the same
 * files, but reaches many people in India through Singapore, too slowly to play them.
 * The number goes up whenever a file changes, because phones keep them for a year.
 */
export const FILM_HOSTS = [`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/film/2/`, "/film/"]

const seenKey = (userId: string) => `unwise-film-seen:${userId}`
const DAY = 24 * 60 * 60 * 1000
/** Without storage it is at least not shown twice in one visit. */
const seenNow = new Set<string>()

let isPasswordNew = false
/**
 * After a typed password, iPhones ask on top of the app whether to save it, and the page is not told.
 * The film would run behind that question, so it waits for a tap.
 */
export const filmWaits = {
  set: () => { isPasswordNew = true },
  get: () => isPasswordNew,
}

/** Only for new accounts, so that nobody who has been here for months is welcomed. */
export const shouldSeeFilm = (user: { id: string; created_at: string }) => {
  // Whoever comes with an invite is on the way to that group and sees it the next time.
  if (seenNow.has(user.id) || pendingInvite.get()) return false
  // Asked this way round, an unknown date counts as an old account.
  const isNew = Date.now() - new Date(user.created_at).getTime() < DAY
  if (!isNew) return false
  try {
    return localStorage.getItem(seenKey(user.id)) !== "1"
  } catch {
    return true
  }
}

export const markFilmSeen = (userId: string) => {
  seenNow.add(userId)
  try {
    localStorage.setItem(seenKey(userId), "1")
  } catch {
    // It can come back on the next visit, and Skip is right there.
  }
}
