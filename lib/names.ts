const graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter() : undefined
/** The first character as people see it: an emoji or a Tamil letter can be several in the text. */
const firstOf = (word: string) => (graphemes ? graphemes.segment(word)[Symbol.iterator]().next().value?.segment : Array.from(word)[0]) ?? ""

export const initialsOf = (name: string | undefined, most = 2) => {
  const words = (name ?? "").replace(/ \(.*\)$/, "").split(/\s+/).filter(Boolean)
  const named = words.filter((word) => /[\p{L}\p{N}]/u.test(firstOf(word)))
  return (named.length > 0 ? named.slice(0, most) : words.slice(0, 1)).map(firstOf).join("").toUpperCase() || "?"
}

/** Two people can have the same name, and a bill must not end up with the other one. */
export const tellApart = <T extends { id: string; name: string; is_placeholder?: boolean; is_guest?: boolean }>(members: T[], meId?: string): T[] =>
  members.map((m) => {
    const same = members.filter((other) => other.name === m.name)
    if (same.length < 2) return m
    // In the order they joined, so that a number stays with the same person.
    const number = same.indexOf(m) + 1
    return { ...m, name: m.is_placeholder || m.is_guest ? `${m.name} (guest ${number})` : m.id === meId ? `${m.name} (you)` : `${m.name} (${number})` }
  })
