// Lightweight IndexedDB-backed cache for DSR reference data:
//  - my_projects: projects the current user is assigned to (cached for offline form)
//  - my_recent_dsrs: own submitted reports (last 7 days) for read-only browsing
//  - manpower_trades: list of trade names
// All entries are keyed by (user_id, kind) so multi-user devices stay clean.

const DB_NAME = "dsr_cache";
const DB_VERSION = 1;
const STORE = "kv";

type Entry = { key: string; value: any; updated_at: string };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function k(userId: string | null | undefined, kind: string) {
  return `${userId ?? "anon"}:${kind}`;
}

export async function cacheGet<T>(userId: string | null | undefined, kind: string): Promise<{ value: T; updated_at: string } | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, "readonly");
    const r = t.objectStore(STORE).get(k(userId, kind));
    r.onsuccess = () => {
      const row = r.result as Entry | undefined;
      resolve(row ? { value: row.value as T, updated_at: row.updated_at } : null);
    };
    r.onerror = () => reject(r.error);
  });
}

export async function cacheSet<T>(userId: string | null | undefined, kind: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite");
    const r = t.objectStore(STORE).put({ key: k(userId, kind), value, updated_at: new Date().toISOString() } satisfies Entry);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
}
