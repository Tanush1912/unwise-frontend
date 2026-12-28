/** Keeps things on this phone that are too big or too important for localStorage. */

/** Safari sometimes never answers. The app has to go on without what is stored then. */
const ANSWERS_WITHIN = 3000

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("unwise", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("things")
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

let database: Promise<IDBDatabase> | undefined
const ask = async <T,>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) => {
  const db = await (database ??= open().then((db) => {
    // iOS closes it after a while in the background.
    db.onclose = () => { database = undefined }
    return db
  }))
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction("things", mode)
    const request = action(transaction.objectStore("things"))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  }).catch((error) => {
    database = undefined
    throw error
  })
}

const run = <T,>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      database = undefined
      reject(new Error("The storage on this phone does not answer"))
    }, ANSWERS_WITHIN)
    ask(mode, action).then(resolve, reject).finally(() => clearTimeout(timer))
  })

const startingWith = (prefix: string) => IDBKeyRange.bound(prefix, prefix + "\uffff")

export const deviceStore = {
  get: <T,>(key: string) => run<T | undefined>("readonly", (store) => store.get(key)),
  set: (key: string, value: unknown) => run("readwrite", (store) => store.put(value, key)),
  /** Changes a value in one step, so that two windows never overwrite each other. */
  update: async <T,>(key: string, change: (value: T | undefined) => T) => {
    let changed: T
    await run("readwrite", (store) => {
      const request: IDBRequest = store.get(key)
      request.onsuccess = () => {
        changed = change(request.result)
        store.put(changed, key)
      }
      return request
    })
    return changed!
  },
  remove: (key: string) => run("readwrite", (store) => store.delete(key)),
  keys: async (prefix: string) => (await run("readonly", (store) => store.getAllKeys(startingWith(prefix)))) as string[],
  removeAll: (prefix: string) => run("readwrite", (store) => store.delete(startingWith(prefix))),
}
