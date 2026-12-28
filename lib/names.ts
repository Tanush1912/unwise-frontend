/** Two people can have the same name, and a bill must not end up with the other one. */
export const tellApart = <T extends { id: string; name: string; is_placeholder?: boolean; is_guest?: boolean }>(members: T[], meId?: string): T[] =>
  members.map((m) => {
    const same = members.filter((other) => other.name === m.name)
    if (same.length < 2) return m
    // In the order they joined, so that a number stays with the same person.
    const number = same.indexOf(m) + 1
    return { ...m, name: m.is_placeholder || m.is_guest ? `${m.name} (guest ${number})` : m.id === meId ? `${m.name} (you)` : `${m.name} (${number})` }
  })
