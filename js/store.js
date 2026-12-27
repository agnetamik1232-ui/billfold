// Billfold — saving on the buyer's own device (IndexedDB, with localStorage as a fallback).
import { normalise } from "./model.js";

const DB = "billfold", STORE = "kv", KEY = "state";
let dbp = null;

function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!("indexedDB" in self)) return reject(new Error("no indexedDB"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function idbGet(key) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}

async function idbSet(key, val) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  });
}

export async function load() {
  let a = null, b = null;
  try { a = await idbGet(KEY); } catch { /* fall back */ }
  try { b = JSON.parse(localStorage.getItem("billfold-state") || "null"); } catch { b = null; }
  // If saving to IndexedDB ever failed, the newer copy is in localStorage: take whichever was saved last.
  const raw = a && b ? ((b.meta?.savedAt || 0) > (a.meta?.savedAt || 0) ? b : a) : a || b;
  return raw ? normalise(raw) : null;
}

let timer = null, pending = null;
export function save(state) {
  if (state.meta?.demo) return;
  pending = state;
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}

export async function flush() {
  if (!pending) return;
  const snapshot = JSON.parse(JSON.stringify(pending));
  pending = null;
  snapshot.meta = { ...(snapshot.meta || {}), savedAt: Date.now() };
  try { await idbSet(KEY, snapshot); try { localStorage.removeItem("billfold-state"); } catch { /* ignore */ } }
  catch { try { localStorage.setItem("billfold-state", JSON.stringify(snapshot)); } catch { /* storage full or blocked */ } }
}

export async function wipe() {
  try { await idbSet(KEY, null); } catch { /* ignore */ }
  try { localStorage.removeItem("billfold-state"); } catch { /* ignore */ }
}

// Ask the browser to keep our data even when space runs low (Safari home-screen apps, Chrome installs).
export async function askToPersist() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist(); return true; }
  catch { return false; }
}

addEventListener("pagehide", flush);
addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
