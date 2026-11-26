/** Sightings live only on this device, in IndexedDB. Nothing is uploaded or shared. */
import type { Sighting } from "./types";

const DB_NAME = "wing-it";
const STORE = "sightings";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listSightings(): Promise<Sighting[]> {
  const all = await tx<Sighting[]>("readonly", (s) => s.getAll() as IDBRequest<Sighting[]>);
  return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export const putSighting = (s: Sighting) => tx("readwrite", (st) => st.put(s));
export const deleteSighting = (id: string) => tx("readwrite", (st) => st.delete(id));
