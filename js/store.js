// Persistance IndexedDB, repli sur localStorage.
import {SCHEMA} from './model.js';
import {emptyDb, parseImport} from './data.js';
const NAME = 'fup-striker', KEY = 'db', LS = 'fup-striker-v2';

const open = () => new Promise((ok, ko) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, ko) => {
  const t = db.transaction('kv', mode), req = fn(t.objectStore('kv'));
  t.oncomplete = () => { db.close(); ok(req.result); }; t.onerror = t.onabort = () => { db.close(); ko(t.error); };
}); };

/** Migrations successives : ajouter une entrée à chaque changement de SCHEMA. */
export function migrate(raw){
  if (!raw) return emptyDb();
  if ((raw.schema || 1) > SCHEMA) throw new Error('Données créées par une version plus récente du logiciel.');
  if ((raw.schema || 1) < 2) return parseImport(raw);
  return {...emptyDb(), ...raw};
}
export async function loadDb(){
  let raw;
  try { raw = await tx('readonly', s => s.get(KEY)); } catch { /* repli ci-dessous */ }
  if (!raw) try { raw = JSON.parse(localStorage.getItem(LS)); } catch { /* aucune donnée */ }
  return migrate(raw);
}
let chain = Promise.resolve();
export function saveDb(db){
  const copy = structuredClone(db);
  const run = async () => {
    try { await tx('readwrite', s => s.put(copy, KEY)); }
    catch { localStorage.setItem(LS, JSON.stringify(copy)); }
  };
  chain = chain.then(run, run);
  return chain;
}
export async function clearDb(){ try { await tx('readwrite', s => s.delete(KEY)); } catch { /* ignore */ } try { localStorage.removeItem(LS); } catch { /* ignore */ } }
