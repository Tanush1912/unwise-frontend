/**
 * The currency this person last picked in a group, so that a week in Thailand does not mean
 * picking baht every time. Forgotten once the group's default changes.
 */
export const lastCurrency = {
  key: (groupId: string) => `unwise-currency:${groupId}`,
  get: (groupId: string, groupDefault: string) => {
    try {
      const [code, savedDefault] = (localStorage.getItem(lastCurrency.key(groupId)) ?? "").split("|")
      return code && savedDefault === groupDefault ? code : null
    } catch {
      return null
    }
  },
  set: (groupId: string, code: string, groupDefault: string) => {
    try {
      localStorage.setItem(lastCurrency.key(groupId), `${code}|${groupDefault}`)
    } catch {
      // Private windows can refuse storage. The default is used instead.
    }
  },
}
