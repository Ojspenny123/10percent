/** The browser's own database, used as a plain key-value shelf. Nothing here talks to a server. */

const NAME = "ten-percent";
const VERSION = 1;

export const STORES = ["slots", "saves", "backups", "backupData", "meta"] as const;
export type StoreName = (typeof STORES)[number];

let opening: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (opening) return opening;
  const attempt = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser cannot keep saves on the device. Try another browser, and switch off private browsing."));
      return;
    }
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: store === "meta" ? "key" : "id" });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      // Another tab asked to upgrade, or the browser closed the connection: open again next time.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      db.onclose = () => {
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("The browser would not open its save storage."));
    request.onblocked = () => reject(new Error("Another tab is holding the save storage. Close other Ten Percent tabs and reload."));
  });
  opening = attempt;
  attempt.catch(() => {
    if (opening === attempt) opening = null;
  });
  return attempt;
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** One transaction. `run` must only issue requests (no awaiting anything else inside it). */
export async function transact<T>(stores: StoreName[], mode: IDBTransactionMode, run: (tx: IDBTransaction, done: (value: T) => void, fail: (error: unknown) => void) => void): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let value: T;
    let failure: unknown;
    let failed = false;
    const fail = (error: unknown) => {
      if (failed) return;
      failed = true;
      failure = error;
      try {
        tx.abort();
      } catch {
        // Already finished.
      }
      reject(error);
    };
    tx.oncomplete = () => {
      if (!failed) resolve(value);
    };
    tx.onerror = () => fail(tx.error ?? new Error("The browser could not write the save."));
    tx.onabort = () => {
      if (!failed) fail(tx.error ?? new Error("The browser stopped saving. Nothing was changed."));
      else void failure;
    };
    try {
      run(tx, (result) => {
        value = result;
      }, fail);
    } catch (error) {
      fail(error);
    }
  });
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return wrap(db.transaction(store, "readonly").objectStore(store).getAll() as IDBRequest<T[]>);
}

export async function getOne<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await openDb();
  return wrap(db.transaction(store, "readonly").objectStore(store).get(key) as IDBRequest<T | undefined>);
}

export async function putOne(store: StoreName, value: unknown): Promise<void> {
  const db = await openDb();
  await wrap(db.transaction(store, "readwrite").objectStore(store).put(value));
}

export async function metaGet<T>(key: string): Promise<T | undefined> {
  const row = await getOne<{ key: string; value: T }>("meta", key);
  return row?.value;
}

export async function metaSet(key: string, value: unknown): Promise<void> {
  await putOne("meta", { key, value });
}
