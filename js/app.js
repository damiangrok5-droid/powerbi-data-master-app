// Power BI Data Master — powłoka aplikacji: routing, nawigacja, motyw, projekty, integracja z workerem.
import { state, newProject, emit, onChange } from './state.js';
import { esc, icon, debounce, uid, fmtInt, download } from './util.js';
import * as store from './storage.js';
import { call, onProgress } from './workerClient.js';
import { computeDerived } from './engine.js';
import { buildDemoFiles } from './demo.js';
import { ROUTES, GROUPS } from './routes.js';

const $ = (s, r = document) => r.querySelector(s);
const registered = new Set();
export const ctx = {
  state, get D() { return state.derived; }, rerender: () => render(), recompute, toast, navigate, analyze, addFiles, reinspect, removeFile, loadDemo, setOverride, save: () => saveNow(), ensureWorkerFiles, openProjects
};

/* ---------- Motyw ---------- */
const THEMES = ['auto', 'light', 'dark'];
function applyTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('pbi-theme', t); } catch (e) { }
  const b = $('#themeBtn'); b.innerHTML = icon(t === 'auto' ? 'auto' : t === 'light' ? 'sun' : 'moon', 20); b.setAttribute('aria-label', 'Motyw: ' + ({ auto: 'automatyczny', light: 'jasny', dark: 'ciemny' })[t] + '. Zmień motyw');
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { if (t !== 'auto') m.setAttribute('content', t === 'dark' ? '#000000' : '#f2f2f7'); });
}
$('#themeBtn').addEventListener('click', () => { const cur = localStorage.getItem('pbi-theme') || 'auto'; applyTheme(THEMES[(THEMES.indexOf(cur) + 1) % 3]); });
applyTheme(localStorage.getItem('pbi-theme') || 'auto');

/* ---------- Komunikaty ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); }
function busy(text, pct) {
  const b = $('#busy'), p = $('#progressBar');
  if (text) { b.textContent = text; b.classList.add('on'); p.style.width = (pct == null ? 30 : Math.max(5, pct)) + '%'; }
  else { b.classList.remove('on'); p.style.width = '100%'; setTimeout(() => { p.style.width = '0'; }, 300); }
}
onProgress((text, pct) => busy(text, pct));

/* ---------- Nawigacja ---------- */
function navHtml() {
  const D = state.derived; const k = D && D.kpi;
  const counts = { questions: k ? k.openQuestions : 0, mapping: k ? k.pendingMaps : 0 };
  return GROUPS.map(g => `<div class="nav-group"><h2>${esc(g.label)}</h2>${ROUTES.filter(r => r.group === g.id).map(r => `<a href="#/${r.id}" data-route="${r.id}"${state.route === r.id ? ' aria-current="page"' : ''}>${icon(r.icon)}<span>${esc(r.label)}</span>${counts[r.id] ? `<span class="badge warn" aria-label="${counts[r.id]} do decyzji">${counts[r.id]}</span>` : ''}</a>`).join('')}</div>`).join('');
}
function renderNav() {
  $('#nav').innerHTML = navHtml(); $('#navDrawer').innerHTML = navHtml();
  const tabs = [['dashboard', 'Pulpit', 'dashboard'], ['import', 'Import', 'upload'], ['diagram', 'Diagram', 'diagram'], ['questions', 'Decyzje', 'help']];
  $('#tabbar').innerHTML = tabs.map(([id, l, ic]) => `<a href="#/${id}"${state.route === id ? ' aria-current="page"' : ''}>${icon(ic, 22)}<span>${l}</span></a>`).join('') + `<button type="button" id="tabMore">${icon('menu', 22)}<span>Więcej</span></button>`;
  $('#tabMore').addEventListener('click', openDrawer);
}
function openDrawer() { const d = $('#drawer'); d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); setTimeout(() => { const a = d.querySelector('a'); a && a.focus(); }, 50); }
function closeDrawer() { const d = $('#drawer'); d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); }
$('#menuBtn').addEventListener('click', openDrawer);
$('#drawer').addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.closest('a')) closeDrawer(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawer(); const m = document.querySelector('.modal'); if (m) m.remove(); } });
function navigate(route) { if (location.hash !== '#/' + route) location.hash = '#/' + route; else render(); }
window.addEventListener('hashchange', () => render(true));

/* ---------- Render ---------- */
const viewCache = new Map();
async function loadView(r) { if (!viewCache.has(r.module)) viewCache.set(r.module, await import('./views/' + r.module + '.js')); return viewCache.get(r.module); }
async function render(scrollTop) {
  const id = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
  const r = ROUTES.find(x => x.id === id) || ROUTES[0];
  state.route = r.id; renderNav();
  $('#demoBanner').hidden = !state.project.demo;
  $('#projectName').value = state.project.name;
  document.title = r.label + ' — Power BI Data Master';
  const view = $('#view');
  try {
    const mod = await loadView(r);
    view.innerHTML = mod.render(ctx, r);
    mod.mount && mod.mount(view, ctx, r);
  } catch (e) { console.error(e); view.innerHTML = `<div class="card"><h2>Błąd widoku</h2><p class="muted">${esc(e.message)}</p></div>`; }
  wireCopy(view);
  if (scrollTop) { window.scrollTo(0, 0); }
}
function wireCopy(root) {
  root.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const el = root.querySelector(b.dataset.copy) || b.closest('.pre').querySelector('pre');
    try { await navigator.clipboard.writeText(el.textContent); toast('Skopiowano do schowka'); } catch (e) { toast('Nie udało się skopiować — zaznacz tekst ręcznie'); }
  }));
}

/* ---------- Obliczenia ---------- */
function recompute() {
  try { state.derived = computeDerived(state.project); }
  catch (e) { console.error(e); state.derived = null; toast('Błąd analizy: ' + e.message); }
}
function setOverride(path, key, value) {
  const o = state.project.overrides;
  if (value === undefined || value === null) delete o[path][key]; else o[path][key] = value;
  recompute(); emit('override'); render();
}

/* ---------- Zapis ---------- */
const saveNow = async () => {
  try { await store.saveProject(state.project); $('#saveState').textContent = 'Zapisano ' + new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }); }
  catch (e) { $('#saveState').textContent = 'Nie zapisano (pamięć przeglądarki)'; }
};
const saveLater = debounce(saveNow, 600);
onChange(() => saveLater());
$('#projectName').addEventListener('change', (e) => { state.project.name = e.target.value.trim() || 'Projekt bez nazwy'; emit('name'); });

/* ---------- Pliki ---------- */
const EXT_OK = ['csv', 'txt', 'tsv', 'xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'json', 'ndjson', 'jsonl', 'xml', 'parquet'];
function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Niepoprawny XML');
  let best = null;
  const walk = (el) => {
    const counts = {};
    for (const ch of el.children) counts[ch.tagName] = (counts[ch.tagName] || 0) + 1;
    for (const [tag, n] of Object.entries(counts)) if (n >= 2 && (!best || n > best.n)) best = { parent: el, tag, n };
    for (const ch of el.children) walk(ch);
  };
  walk(doc.documentElement);
  const recs = best ? [...best.parent.children].filter(c => c.tagName === best.tag) : [doc.documentElement];
  const headers = []; const idx = new Map(); const rows = [];
  const col = (k) => { if (!idx.has(k)) { idx.set(k, headers.length); headers.push(k); } return idx.get(k); };
  for (const r of recs) {
    const row = [];
    for (const a of r.attributes) row[col('@' + a.name)] = a.value;
    for (const ch of r.children) { if (ch.children.length === 0) row[col(ch.tagName)] = ch.textContent; else for (const g of ch.children) if (!g.children.length) row[col(ch.tagName + '.' + g.tagName)] = g.textContent; }
    if (!r.children.length && r.textContent.trim()) row[col('wartosc')] = r.textContent.trim();
    rows.push(row);
  }
  return { grid: [headers].concat(rows.map(r => headers.map((_, i) => r[i] ?? null))), element: best ? best.tag : doc.documentElement.tagName };
}
async function registerFile(f, buffer) {
  if (f.ext === 'xml') {
    const dec = new TextDecoder('utf-8').decode(buffer);
    const { grid, element } = parseXml(dec);
    f.xmlElement = element;
    await call('register', { fileId: f.id, name: f.name, ext: 'xmlrows', grid });
  } else await call('register', { fileId: f.id, name: f.name, ext: f.ext, buffer: buffer.slice(0) });
  registered.add(f.id);
}
async function inspectFile(f) {
  const res = await call('inspect', { fileId: f.id, options: f.options });
  const prevSel = f.sheets ? f.sheets.filter(s => s.selected).map(s => s.name) : null;
  f.sheets = res.sheets.map(s => ({ name: s.name, totalRows: s.totalRows, preview: s.preview, headerFixed: s.headerFixed, selected: f.options.sheets && f.options.sheets.length ? f.options.sheets.includes(s.name) : prevSel ? prevSel.includes(s.name) : true }));
  f.detectedEncoding = res.encoding; f.detectedSeparator = res.separator; f.status = 'gotowy'; f.error = null;
}
async function addFiles(list, meta = {}) {
  const arr = [...list]; if (!arr.length) return;
  const profiles = store.getImportProfiles();
  let i = 0;
  for (const file of arr) {
    i++;
    const name = file.name; const ext = name.split('.').pop().toLowerCase();
    if (!EXT_OK.includes(ext)) { toast(`Pominięto ${name}: nieobsługiwany format`); continue; }
    busy(`Wczytywanie ${name} (${i}/${arr.length})`, i / arr.length * 100);
    const buffer = file.buffer || await file.arrayBuffer();
    const prof = profiles[name.toLowerCase()];
    const f = { id: uid('f'), name, ext, size: buffer.byteLength, source: (meta[name] && meta[name].source) || (prof && prof.source) || '', options: Object.assign({ encoding: 'auto', separator: 'auto', headerRow: 1, decimal: 'auto', dateFormat: 'auto' }, (prof && prof.options) || {}, (meta[name] && meta[name].options) || {}), status: 'wczytywanie', addedAt: new Date().toISOString(), profileApplied: !!prof };
    try {
      await registerFile(f, buffer);
      await inspectFile(f);
      f.stored = buffer.byteLength < 150 * 1048576 ? await store.saveFile(state.project.id, f.id, buffer) : false;
    } catch (e) { f.status = 'błąd'; f.error = e.message; }
    state.project.files.push(f);
  }
  busy(null); emit('files'); render();
}
async function ensureWorkerFiles() {
  for (const f of state.project.files) {
    if (registered.has(f.id)) continue;
    const buf = f.stored ? await store.loadFile(state.project.id, f.id) : null;
    if (!buf) { f.status = 'brak pliku'; f.error = 'Surowy plik nie jest zapisany w przeglądarce — dodaj go ponownie, aby przeliczyć analizę.'; continue; }
    await registerFile(f, buf);
  }
}
async function reinspect(fileId) {
  const f = state.project.files.find(x => x.id === fileId); if (!f) return;
  try { await ensureWorkerFiles(); busy('Odczyt ' + f.name); await inspectFile(f); } catch (e) { f.status = 'błąd'; f.error = e.message; }
  busy(null); emit('files'); render();
}
async function removeFile(fileId) {
  state.project.files = state.project.files.filter(f => f.id !== fileId);
  await call('unregister', { fileId }); registered.delete(fileId);
  emit('files'); render();
}
async function analyze() {
  const files = state.project.files.filter(f => f.status !== 'błąd' && f.status !== 'brak pliku');
  if (!files.length) { toast('Dodaj co najmniej jeden poprawny plik'); return; }
  try {
    await ensureWorkerFiles();
    busy('Analiza danych…', 5);
    const t0 = performance.now();
    const payload = files.filter(f => registered.has(f.id)).map(f => ({ fileId: f.id, options: Object.assign({}, f.options, { sheets: f.sheets ? f.sheets.filter(s => s.selected).map(s => s.name) : [] }) }));
    const res = await call('analyze', { files: payload });
    if (res.fileErrors) for (const fe of res.fileErrors) { const f = state.project.files.find(x => x.id === fe.fileId); if (f) { f.status = 'błąd'; f.error = fe.error; } }
    state.project.analysis = { tables: res.tables, pairs: res.pairs, analyzedAt: new Date().toISOString(), ms: Math.round(performance.now() - t0) };
    // zachowaj tylko decyzje/override dla istniejących tabel
    recompute(); busy(null); emit('analysis');
    toast(`Przeanalizowano ${fmtInt(res.tables.length)} tabel w ${Math.round((performance.now() - t0) / 100) / 10} s`);
    navigate('dashboard');
  } catch (e) { busy(null); console.error(e); toast('Błąd analizy: ' + e.message); }
}
async function loadDemo() {
  await call('clear'); registered.clear();
  state.project = newProject('Projekt demonstracyjny'); state.project.demo = true; state.derived = null;
  const files = buildDemoFiles(window.XLSX);
  const meta = {}; for (const f of files) meta[f.name] = { source: f.source, options: f.options };
  await addFiles(files.map(f => ({ name: f.name, buffer: f.buffer })), meta);
  await analyze();
}
$('#leaveDemo').addEventListener('click', async () => { await call('clear'); registered.clear(); state.project = newProject(); state.derived = null; emit('new'); navigate('import'); });

/* ---------- Projekty ---------- */
async function openProjects() {
  const list = await store.listProjects().catch(() => []);
  const m = document.createElement('div'); m.className = 'modal drawer open'; m.setAttribute('aria-hidden', 'false');
  m.innerHTML = `<div class="drawer-bg" data-close></div><div class="drawer-panel" role="dialog" aria-modal="true" aria-label="Projekty" style="left:auto;right:0;width:min(420px,92vw);transform:none;border-left:1px solid var(--sep)">
    <div class="drawer-head"><h2>Projekty</h2><button class="icon-btn" data-close aria-label="Zamknij">${icon('x', 20)}</button></div>
    <div class="stack">
      <div class="row"><button class="btn btn-primary" data-act="new">${icon('plus')}Nowy projekt</button><button class="btn" data-act="export">${icon('download')}Eksport projektu (JSON)</button><button class="btn" data-act="import">${icon('upload')}Import projektu (JSON)</button></div>
      <p class="small muted">Projekty zapisują się automatycznie w tej przeglądarce (IndexedDB): konfiguracja importu, wyniki analizy, decyzje i układ diagramu. Plik JSON projektu nie zawiera surowych danych — tylko profile, próbki podglądu (do 200 wierszy na tabelę) i decyzje.</p>
      <h3>Zapisane w przeglądarce</h3>
      ${list.length ? `<ul class="list">${list.map(p => `<li class="card-mini" style="justify-content:space-between;align-items:center"><div style="min-width:0"><strong>${esc(p.name)}</strong>${p.demo ? ' <span class="demo-tag">DEMO</span>' : ''}<div class="small muted">${esc(new Date(p.updatedAt).toLocaleString('pl-PL'))} · ${p.files} plików · ${p.tables} tabel</div></div><div class="row"><button class="btn btn-sm" data-open="${esc(p.id)}">Otwórz</button><button class="icon-btn" data-del="${esc(p.id)}" aria-label="Usuń projekt ${esc(p.name)}">${icon('trash')}</button></div></li>`).join('')}</ul>` : '<p class="muted">Brak zapisanych projektów.</p>'}
    </div></div>`;
  document.body.appendChild(m);
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('button, [data-close]'); if (!b) return;
    if (b.hasAttribute('data-close')) return m.remove();
    if (b.dataset.act === 'new') { await call('clear'); registered.clear(); state.project = newProject(); state.derived = null; emit('new'); m.remove(); navigate('import'); }
    if (b.dataset.act === 'export') { download((state.project.name || 'projekt').replace(/[^\w\-ąćęłńóśźż ]+/gi, '_') + '.pbidm.json', JSON.stringify(Object.assign({ format: 'power-bi-data-master', formatVersion: 1 }, state.project), null, 1), 'application/json'); }
    if (b.dataset.act === 'import') { $('#projectFile').click(); m.remove(); }
    if (b.dataset.open) { const p = await store.loadProject(b.dataset.open); if (p) { await call('clear'); registered.clear(); state.project = p; recompute(); m.remove(); emit('open'); navigate('dashboard'); toast('Otwarto projekt'); } }
    if (b.dataset.del) { if (confirm('Usunąć projekt z tej przeglądarki?')) { const p = await store.loadProject(b.dataset.del); await store.deleteProject(b.dataset.del, p ? p.files.map(f => f.id) : []); m.remove(); openProjects(); } }
  });
  setTimeout(() => m.querySelector('button').focus(), 30);
}
$('#projectsBtn').addEventListener('click', openProjects);
$('#projectFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    if (!p.files || !p.overrides) throw new Error('To nie jest plik projektu Power BI Data Master');
    delete p.format; delete p.formatVersion; p.id = p.id || uid('prj');
    for (const x of p.files) x.stored = false;
    await call('clear'); registered.clear(); state.project = p; recompute(); emit('import'); navigate('dashboard'); toast('Zaimportowano projekt');
  } catch (err) { toast('Nie można wczytać projektu: ' + err.message); }
  e.target.value = '';
});

/* ---------- Start ---------- */
(async function init() {
  try {
    const last = store.lastProjectId();
    if (last) { const p = await store.loadProject(last); if (p) { state.project = p; recompute(); } }
  } catch (e) { }
  render();
})();
window.__pbi = ctx; // dostęp do testów automatycznych
