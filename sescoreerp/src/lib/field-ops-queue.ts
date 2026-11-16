// Generic offline queue for field operations (punch/snags, material indents,
// RA measurements, RA approvals). Stores Blob photos alongside JSON payload.
// One IndexedDB store: "pending" keyed by local_id.

const DB_NAME = "field_ops_offline";
const DB_VERSION = 1;
const STORE = "pending";

export type FieldOpKind = "snag" | "indent" | "ra_measure" | "ra_approve" | "rfi";

export type QueuedPhoto = {
  blob: Blob;
  name: string;
  lat: number | null;
  lng: number | null;
  captured_at: string;
};

export type QueuedOp<P = unknown> = {
  local_id: string;
  kind: FieldOpKind;
  payload: P;
  photos?: QueuedPhoto[];
  created_at: string;
  attempts: number;
  last_error?: string | null;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: "local_id" });
        s.createIndex("by_kind", "kind", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function enqueueOp<P>(
  kind: FieldOpKind,
  payload: P,
  photos?: QueuedPhoto[],
): Promise<string> {
  const local_id = crypto.randomUUID();
  const rec: QueuedOp<P> = {
    local_id, kind, payload, photos: photos ?? [],
    created_at: new Date().toISOString(), attempts: 0, last_error: null,
  };
  await tx<IDBValidKey>("readwrite", (s) => s.put(rec));
  return local_id;
}

export async function listOps(kind?: FieldOpKind): Promise<QueuedOp[]> {
  const all = await tx<QueuedOp[]>("readonly", (s) => s.getAll() as IDBRequest<QueuedOp[]>);
  return kind ? all.filter((o) => o.kind === kind) : all;
}

export async function removeOp(local_id: string): Promise<void> {
  await tx<undefined>("readwrite", (s) => s.delete(local_id) as IDBRequest<undefined>);
}

export async function updateOp(rec: QueuedOp): Promise<void> {
  await tx<IDBValidKey>("readwrite", (s) => s.put(rec));
}
