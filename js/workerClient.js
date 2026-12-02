// Prosty klient RPC dla Web Workera.
let worker = null, seq = 0; const pending = new Map(); let progressCb = null;
function ensure() {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.js', import.meta.url));
  worker.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'progress') { progressCb && progressCb(m.text, m.pct); return; }
    if (m.type === 'fileError') { progressCb && progressCb('Błąd pliku: ' + m.error, null, m); const p = pending.get(m.id); if (p) p.fileErrors.push({ fileId: m.fileId, error: m.error }); return; }
    const p = pending.get(m.id); if (!p) return; pending.delete(m.id);
    if (m.type === 'error') p.rej(new Error(m.error)); else { if (m.result && p.fileErrors.length) m.result.fileErrors = p.fileErrors; p.res(m.result); }
  };
  worker.onerror = (e) => { for (const p of pending.values()) p.rej(new Error(e.message || 'Błąd workera')); pending.clear(); };
  return worker;
}
export function onProgress(cb) { progressCb = cb; }
export function call(type, payload = {}, transfer = []) {
  const w = ensure(); const id = ++seq;
  return new Promise((res, rej) => { pending.set(id, { res, rej, fileErrors: [] }); w.postMessage(Object.assign({ type, id }, payload), transfer); });
}
