import { esc, icon, emptyState } from '../util.js';
export function needData(ctx, what = 'tej sekcji') {
  if (ctx.D) return null;
  const hasFiles = ctx.state.project.files.length > 0;
  return `<div class="card">${emptyState(hasFiles ? 'Dane czekają na analizę' : 'Brak danych do analizy', hasFiles ? `Pliki są dodane. Uruchom analizę, aby wypełnić ${what}.` : `Zaimportuj pliki (XLSX, CSV, JSON, TXT, XML, Parquet) albo wczytaj dane demonstracyjne, aby wypełnić ${what}.`, `<div class="row" style="justify-content:center;margin-top:8px">${hasFiles ? `<button class="btn btn-primary" data-act="analyze">${icon('refresh')}Analizuj dane</button>` : `<a class="btn btn-primary" href="#/import">${icon('upload')}Importuj pliki</a><button class="btn" data-act="demo">Dane demonstracyjne</button>`}</div>`)}</div>`;
}
export function wireCommon(root, ctx) {
  root.querySelectorAll('[data-act="analyze"]').forEach(b => b.addEventListener('click', () => ctx.analyze()));
  root.querySelectorAll('[data-act="demo"]').forEach(b => b.addEventListener('click', () => ctx.loadDemo()));
}
export function head(title, desc, actions = '') {
  return `<div class="page-head"><div><h1>${esc(title)}</h1>${desc ? `<p>${desc}</p>` : ''}</div>${actions ? `<div class="row">${actions}</div>` : ''}</div>`;
}
export function tableLabel(t) { return t.fileName + (t.multiSheet ? ' / ' + t.sheet : ''); }
export function tablePicker(D, selected, id = 'tablePick', label = 'Tabela') {
  return `<label class="field" style="max-width:420px"><span>${esc(label)}</span><select class="input" id="${id}">${D.tables.map(t => `<option value="${esc(t.id)}"${t.id === selected ? ' selected' : ''}>${esc(tableLabel(t))} · ${t.rowCount} w.</option>`).join('')}</select></label>`;
}
export function codeBlock(code, id) { return `<div class="pre"><pre class="code" id="${id}">${esc(code)}</pre><button class="btn btn-sm copy" data-copy="#${id}" aria-label="Kopiuj kod">${icon('copy', 16)}Kopiuj</button></div>`; }
export function scoreHtml(s) { const c = s >= 85 ? 'ok' : s >= 65 ? 'warn' : 'bad'; return `<span class="score ${c}"><span class="dot"></span>${s}</span>`; }
export const roleChip = (r) => ({ fakt: '<span class="chip chip-info">fakt</span>', wymiar: '<span class="chip chip-ok">wymiar</span>', kalendarz: '<span class="chip chip-ok">kalendarz</span>', slownik: '<span class="chip">słownik</span>', pomost: '<span class="chip chip-warn">pomost</span>', mapujaca: '<span class="chip chip-warn">mapująca</span>', techniczna: '<span class="chip">techniczna</span>', agregacyjna: '<span class="chip">agregacyjna</span>' })[r] || `<span class="chip">${esc(r)}</span>`;
