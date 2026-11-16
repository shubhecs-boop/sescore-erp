// Tiny IndexedDB wrapper for offline DSR queue.
// One store: "pending" — each record holds the full report + photo Blobs.
// We only queue NEW reports (no offline edits to existing ones), which keeps
// conflict resolution to the (project_id, report_date) unique constraint.

const DB_NAME = "dsr_offline";
const DB_VERSION = 1;
const STORE = "pending";

export type PendingPhoto = {
  blob: Blob;
  name: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  captured_at: string;
};

export type PendingReport = {
  local_id: string;
  project_id: string;
  report_date: string;
  weather?: string | null;
  manpower?: Record<string, number>;
  work_done?: string | null;
  issues?: string | null;
  next_day_plan?: string | null;
  status?: string;
  submitted_by?: string | null;
  client_updated_at: string; // local edit timestamp, used to detect conflicts
  photos: PendingPhoto[];
  last_error?: string | null;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: "local_id" });
        s.createIndex("by_project", "project_id", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | Promise<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const s = t.objectStore(STORE);
        const out = fn(s);
        if (out instanceof Promise) {
          out.then(resolve, reject);
        } else {
          out.onsuccess = () => resolve(out.result);
          out.onerror = () => reject(out.error);
        }
      }),
  );
}

export async function queueReport(r: Omit<PendingReport, "local_id" | "client_updated_at"> & { local_id?: string; client_updated_at?: string }): Promise<string> {
  const local_id = r.local_id ?? crypto.randomUUID();
  const rec: PendingReport = {
    ...r,
    local_id,
    client_updated_at: r.client_updated_at ?? new Date().toISOString(),
  } as PendingReport;
  await tx<IDBValidKey>("readwrite", (s) => s.put(rec));
  return local_id;
}

export async function listPending(projectId?: string): Promise<PendingReport[]> {
  const all = await tx<PendingReport[]>("readonly", (s) => s.getAll() as IDBRequest<PendingReport[]>);
  return projectId ? all.filter((r) => r.project_id === projectId) : all;
}

export async function removePending(localId: string): Promise<void> {
  await tx<undefined>("readwrite", (s) => s.delete(localId) as IDBRequest<undefined>);
}

export async function updatePending(rec: PendingReport): Promise<void> {
  await tx<IDBValidKey>("readwrite", (s) => s.put(rec));
}
