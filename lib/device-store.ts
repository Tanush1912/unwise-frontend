/** Keeps things on this phone that are too big or too important for localStorage. */
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("unwise", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("things")
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

let database: Promise<IDBDatabase> | undefined
const run = async <T,>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) => {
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

export const deviceStore = {
  get: <T,>(key: string) => run<T | undefined>("readonly", (store) => store.get(key)),
  set: (key: string, value: unknown) => run("readwrite", (store) => store.put(value, key)),
  remove: (key: string) => run("readwrite", (store) => store.delete(key)),
}
