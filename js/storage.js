// Zapis projektów w IndexedDB (konfiguracja, wyniki analizy i — opcjonalnie — surowe pliki), eksport/import JSON.
const DB = 'pbi-data-master', VER = 1;
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' }); if (!db.objectStoreNames.contains('files')) db.createObjectStore('files'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
}
export async function saveProject(p) { const copy = JSON.parse(JSON.stringify(p)); await tx('projects', 'readwrite', s => s.put(copy)); localStorage.setItem('pbi-last-project', p.id); }
export async function loadProject(id) { return tx('projects', 'readonly', s => s.get(id)); }
export async function listProjects() { const all = await tx('projects', 'readonly', s => s.getAll()); return (all || []).map(p => ({ id: p.id, name: p.name, updatedAt: p.updatedAt, demo: p.demo, files: p.files.length, tables: p.analysis ? p.analysis.tables.length : 0 })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); }
export async function deleteProject(id, fileIds) { await tx('projects', 'readwrite', s => s.delete(id)); for (const f of fileIds || []) await tx('files', 'readwrite', s => s.delete(id + '/' + f)); }
export async function saveFile(projectId, fileId, buffer) { try { await tx('files', 'readwrite', s => s.put(buffer, projectId + '/' + fileId)); return true; } catch (e) { return false; } }
export async function loadFile(projectId, fileId) { return tx('files', 'readonly', s => s.get(projectId + '/' + fileId)); }
export const lastProjectId = () => localStorage.getItem('pbi-last-project');
// Zapamiętane konfiguracje importu wg nazwy pliku (bez danych)
export function getImportProfiles() { try { return JSON.parse(localStorage.getItem('pbi-import-profiles') || '{}'); } catch (e) { return {}; } }
export function saveImportProfile(fileName, options, source) { const all = getImportProfiles(); all[fileName.toLowerCase()] = { options, source, savedAt: new Date().toISOString() }; localStorage.setItem('pbi-import-profiles', JSON.stringify(all)); }
export function setImportProfiles(obj) { localStorage.setItem('pbi-import-profiles', JSON.stringify(obj || {})); }
