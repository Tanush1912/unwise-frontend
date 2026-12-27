/** Two people can have the same name, and a bill must not end up with the other one. */
export const tellApart = <T extends { id: string; name: string; is_placeholder?: boolean; is_guest?: boolean }>(members: T[], meId?: string): T[] =>
  members.map((m, i) => {
    if (members.filter((other) => other.name === m.name).length < 2) return m
    return { ...m, name: m.is_placeholder || m.is_guest ? `${m.name} (guest ${i + 1})` : m.id === meId ? `${m.name} (you)` : `${m.name} (${i + 1})` }
  })
