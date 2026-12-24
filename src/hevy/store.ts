import type { Log } from "./api.ts";

/** One record in this browser's own database. When the browser refuses (some private windows do), the log lives until the tab closes. */
const DB = "old-max", STORE = "log", KEY = "mine";
let memory: Log | null = null;

function db(): Promise<IDBDatabase> {
  return new Promise((yes, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error("blocked"));
  });
}
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try {
    return await new Promise<T>((yes, no) => {
      const t = d.transaction(STORE, mode), r = work(t.objectStore(STORE));
      t.oncomplete = () => yes(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally {
    d.close();
  }
}

export async function load(): Promise<Log | null> {
  try { return ((await run("readonly", (s) => s.get(KEY))) as Log | undefined) ?? memory; } catch { return memory; }
}
/** False when the browser kept nothing and the log will be gone with the tab. */
export async function save(log: Log): Promise<boolean> {
  memory = log;
  try { await run("readwrite", (s) => s.put(log, KEY)); return true; } catch { return false; }
}
/** False when the browser refused to delete. The page has to say so instead of claiming the log is gone. */
export async function forget(): Promise<boolean> {
  memory = null;
  try { await run("readwrite", (s) => s.delete(KEY)); return true; } catch { return false; }
}
