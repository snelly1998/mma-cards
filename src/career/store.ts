// Career save, kept in IndexedDB so it survives reloads. One save slot for now.

export interface Career {
  name: string;
  /** How many rungs of the ladder have been beaten (index of the next contract). */
  beaten: number;
  wins: number;
  losses: number;
  draws: number;
  /** Most recent first. */
  history: { opponent: string; outcome: Outcome; at: number }[];
}

export type Outcome = "win" | "loss" | "draw";

const DB = "king-of-the-hexagon";
const STORE = "career";
const SLOT = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** The saved career, or null if there isn't one (or storage is unavailable, e.g. some private windows). */
export async function loadCareer(): Promise<Career | null> {
  try {
    return (await run<Career | undefined>("readonly", (s) => s.get(SLOT))) ?? null;
  } catch {
    return null;
  }
}

export async function saveCareer(c: Career): Promise<void> {
  try {
    await run("readwrite", (s) => s.put(c, SLOT));
  } catch {
    // Storage blocked: the career still works for this session, it just won't be there next time.
  }
}

export async function deleteCareer(): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(SLOT));
  } catch {
    // Nothing to delete.
  }
}

export function newCareer(name: string): Career {
  return { name, beaten: 0, wins: 0, losses: 0, draws: 0, history: [] };
}

/** The career after one fight on the ladder. Beating the next contract moves you up a rung. */
export function recordFight(c: Career, rung: number, opponent: string, outcome: Outcome): Career {
  return {
    ...c,
    beaten: outcome === "win" && rung === c.beaten ? c.beaten + 1 : c.beaten,
    wins: c.wins + (outcome === "win" ? 1 : 0),
    losses: c.losses + (outcome === "loss" ? 1 : 0),
    draws: c.draws + (outcome === "draw" ? 1 : 0),
    history: [{ opponent, outcome, at: Date.now() }, ...c.history].slice(0, 20),
  };
}
