import { esc, icon, fmtBytes, fmtInt, download } from '../util.js';
import { head, wireCommon } from './_common.js';
import { emit } from '../state.js';
import * as store from '../storage.js';
const TEXT = ['csv', 'txt', 'tsv'];
const sepLabel = (s) => s === '\t' ? 'tabulator' : s == null ? '—' : s === ';' ? 'średnik ;' : s === ',' ? 'przecinek ,' : s === '|' ? 'pionowa kreska |' : s;
function fileCard(f, groups) {
  const isText = TEXT.includes(f.ext), multi = f.sheets && f.sheets.length > 1, isGrid = ['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'].includes(f.ext) || isText;
  const sel = f.sheets ? f.sheets.filter(s => s.selected) : [];
  const status = f.status === 'błąd' || f.status === 'brak pliku' ? `<span class="chip chip-bad"><span class="dot"></span>${esc(f.status)}</span>` : `<span class="chip chip-ok"><span class="dot"></span>gotowy</span>`;
  return `<details class="acc" data-file="${esc(f.id)}"${f.status === 'błąd' ? ' open' : ''}>
    <summary>${icon('file')}<strong style="min-width:0;overflow-wrap:anywhere">${esc(f.name)}</strong><span class="chip">${esc(f.ext.toUpperCase())}</span><span class="small muted num">${fmtBytes(f.size)}</span>${status}${f.profileApplied ? '<span class="chip chip-info">zapisana konfiguracja</span>' : ''}<span class="small muted">${esc(f.source || 'bez grupy')}</span>${icon('chev', 16).replace('class="ic"', 'class="ic chev"')}</summary>
    <div class="acc-body">
      ${f.error ? `<p class="chip chip-bad" style="white-space:normal">${esc(f.error)}${f.ext === 'parquet' ? ' — przy dużych lub nietypowych plikach Parquet użyj backendu (README: FastAPI + DuckDB).' : ''}</p>` : ''}
      <div class="form-grid">
        <label class="field"><span>Grupa / źródło danych</span><input class="input" data-k="source" list="groupList" value="${esc(f.source || '')}" placeholder="np. ERP, CRM" autocomplete="off"></label>
        ${isText || ['json', 'xml'].includes(f.ext) ? `<label class="field"><span>Kodowanie${f.detectedEncoding ? ` (wykryto: ${esc(f.detectedEncoding)})` : ''}</span><select class="input" data-k="encoding">${['auto', 'utf-8', 'windows-1250', 'iso-8859-2', 'utf-16le'].map(o => `<option${f.options.encoding === o ? ' selected' : ''} value="${o}">${o === 'auto' ? 'automatycznie' : o}</option>`).join('')}</select></label>` : ''}
        ${isText ? `<label class="field"><span>Separator${f.detectedSeparator ? ` (wykryto: ${esc(sepLabel(f.detectedSeparator))})` : ''}</span><select class="input" data-k="separator">${[['auto', 'automatycznie'], [';', 'średnik ;'], [',', 'przecinek ,'], ['tab', 'tabulator'], ['|', 'pionowa kreska |']].map(([v, l]) => `<option value="${v}"${f.options.separator === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
        ${isGrid && !multi ? `<label class="field"><span>Wiersz nagłówka</span><input class="input" type="number" min="1" max="100" inputmode="numeric" data-k="headerRow" value="${esc(f.options.headerRow || 1)}"></label>` : ''}
        <label class="field"><span>Separator dziesiętny</span><select class="input" data-k="decimal">${[['auto', 'automatycznie'], [',', 'przecinek (1 234,56)'], ['.', 'kropka (1,234.56)']].map(([v, l]) => `<option value="${v}"${f.options.decimal === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Format dat (niejednoznaczne)</span><select class="input" data-k="dateFormat">${[['auto', 'automatycznie (DD/MM)'], ['DMY', 'dzień/miesiąc/rok'], ['MDY', 'miesiąc/dzień/rok']].map(([v, l]) => `<option value="${v}"${f.options.dateFormat === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      ${f.sheets && f.sheets.length ? `<fieldset style="border:0;padding:0;margin:0"><legend class="small muted" style="margin-bottom:6px">${multi ? 'Arkusze / tabele do analizy' : 'Tabela'}</legend><div class="stack">${f.sheets.map(s => `<div class="row"><label class="row" style="min-height:44px;gap:10px"><input type="checkbox" data-sheet="${esc(s.name)}" ${s.selected ? 'checked' : ''} style="width:20px;height:20px"> <span>${esc(s.name)}</span> <span class="small muted num">${fmtInt(s.totalRows)} wierszy</span></label>${multi && !s.headerFixed ? `<label class="row small muted">nagłówek w wierszu <input class="input" style="width:88px" type="number" min="1" inputmode="numeric" data-sheethdr="${esc(s.name)}" value="${esc((f.options.headerRows && f.options.headerRows[s.name]) || f.options.headerRow || 1)}"></label>` : ''}<button class="btn btn-sm" data-prev="${esc(s.name)}">${icon('eye', 16)}Podgląd</button></div>`).join('')}</div></fieldset>` : ''}
      <div class="prev-slot"></div>
      <div class="row"><button class="btn btn-sm" data-save-profile>${icon('save', 16)}Zapisz konfigurację importu</button><button class="btn btn-sm btn-danger" data-remove>${icon('trash', 16)}Usuń plik</button></div>
    </div></details>`;
}
export function render(ctx) {
  const p = ctx.state.project; const groups = [...new Set(p.files.map(f => f.source).filter(Boolean))];
  return `${head('Import danych', 'Dodaj wiele plików jednocześnie. Ustaw kodowanie, separator, wiersz nagłówka i format liczb, wybierz arkusze i przypisz pliki do źródeł. Konfigurację możesz zapisać i użyć ponownie.')}
  <label class="drop" id="drop" for="fileInput">${icon('upload', 28)}<strong>Przeciągnij pliki tutaj lub wybierz z dysku</strong><span class="small muted">XLSX, XLS, CSV, TXT, JSON, XML, Parquet · wiele plików naraz</span><span class="small muted">${icon('lock', 14)} Przetwarzanie lokalne — dane nie opuszczają przeglądarki</span></label>
  <input type="file" id="fileInput" multiple hidden accept=".csv,.txt,.tsv,.xlsx,.xls,.xlsm,.xlsb,.ods,.json,.ndjson,.jsonl,.xml,.parquet">
  <datalist id="groupList">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
  ${p.files.length ? `<section><div class="card-head"><h2>Pliki (${p.files.length})</h2><div class="row"><button class="btn btn-sm" id="exportProfiles">${icon('download', 16)}Eksport konfiguracji</button><label class="btn btn-sm" for="profilesIn">${icon('upload', 16)}Wczytaj konfiguracje</label><input type="file" id="profilesIn" accept=".json" hidden></div></div>${p.files.map(f => fileCard(f, groups)).join('')}</section>
  <div class="row" style="position:sticky;bottom:calc(72px + env(safe-area-inset-bottom));z-index:5"><button class="btn btn-primary" data-act="analyze" style="box-shadow:var(--shadow)">${icon('refresh')}Analizuj dane (${p.files.length})</button><span class="small muted">Po zmianie ustawień uruchom analizę ponownie.</span></div>` : `<p class="muted">Nie dodano jeszcze plików. <button class="btn btn-sm" data-act="demo">Wczytaj dane demonstracyjne</button></p>`}`;
}
function previewTable(sheet, hdr) {
  const rows = sheet.preview || [];
  if (!rows.length) return '<p class="muted small">Brak wierszy.</p>';
  const w = Math.max(...rows.map(r => r.length));
  return `<div class="tbl-wrap" style="max-height:320px"><table class="tbl compact"><thead><tr><th class="n">#</th>${Array.from({ length: w }, (_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr${!sheet.headerFixed && i + 1 === hdr ? ' class="sel" title="wiersz nagłówka"' : ''}><td class="n muted">${i + 1}</td>${Array.from({ length: w }, (_, c) => `<td>${r[c] == null ? '<span class="null">∅</span>' : esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="small muted">Podgląd surowych wierszy (pierwsze 25).${sheet.headerFixed ? ' Nagłówki z nazw pól.' : ' Podświetlony wiersz zostanie użyty jako nagłówek.'}</p>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  const drop = root.querySelector('#drop'), input = root.querySelector('#fileInput');
  input.addEventListener('change', () => { ctx.addFiles(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { if (e.dataTransfer.files.length) ctx.addFiles(e.dataTransfer.files); });
  const files = ctx.state.project.files;
  root.querySelectorAll('[data-file]').forEach(card => {
    const f = files.find(x => x.id === card.dataset.file);
    card.querySelectorAll('[data-k]').forEach(inp => inp.addEventListener('change', () => {
      const k = inp.dataset.k; const v = inp.type === 'number' ? Math.max(1, parseInt(inp.value, 10) || 1) : inp.value;
      if (k === 'source') { f.source = v.trim(); emit('files'); return; }
      f.options[k] = v; emit('files');
      if (['encoding', 'separator'].includes(k)) ctx.reinspect(f.id);
      else { const slot = card.querySelector('.prev-slot'); if (slot.dataset.sheet) slot.innerHTML = previewTable(f.sheets.find(s => s.name === slot.dataset.sheet), f.options.headerRow || 1); }
    }));
    card.querySelectorAll('[data-sheet]').forEach(cb => cb.addEventListener('change', () => { const s = f.sheets.find(x => x.name === cb.dataset.sheet); s.selected = cb.checked; f.options.sheets = f.sheets.filter(x => x.selected).map(x => x.name); emit('files'); }));
    card.querySelectorAll('[data-sheethdr]').forEach(inp => inp.addEventListener('change', () => { f.options.headerRows = f.options.headerRows || {}; f.options.headerRows[inp.dataset.sheethdr] = Math.max(1, parseInt(inp.value, 10) || 1); emit('files'); const slot = card.querySelector('.prev-slot'); if (slot.dataset.sheet === inp.dataset.sheethdr) slot.innerHTML = previewTable(f.sheets.find(s => s.name === slot.dataset.sheet), f.options.headerRows[inp.dataset.sheethdr]); }));
    card.querySelectorAll('[data-prev]').forEach(b => b.addEventListener('click', () => { const s = f.sheets.find(x => x.name === b.dataset.prev); const slot = card.querySelector('.prev-slot'); slot.dataset.sheet = s.name; slot.innerHTML = previewTable(s, (f.options.headerRows && f.options.headerRows[s.name]) || f.options.headerRow || 1); }));
    card.querySelector('[data-remove]').addEventListener('click', () => ctx.removeFile(f.id));
    card.querySelector('[data-save-profile]').addEventListener('click', () => { store.saveImportProfile(f.name, f.options, f.source); ctx.toast('Zapisano konfigurację dla ' + f.name + ' — zostanie użyta przy kolejnym imporcie pliku o tej nazwie'); });
  });
  const ex = root.querySelector('#exportProfiles'); if (ex) ex.addEventListener('click', () => { const cur = store.getImportProfiles(); for (const f of files) cur[f.name.toLowerCase()] = { options: f.options, source: f.source }; download('konfiguracja-importu.json', JSON.stringify(cur, null, 1), 'application/json'); });
  const pin = root.querySelector('#profilesIn'); if (pin) pin.addEventListener('change', async () => { try { const obj = JSON.parse(await pin.files[0].text()); store.setImportProfiles(Object.assign(store.getImportProfiles(), obj)); for (const f of files) { const pr = obj[f.name.toLowerCase()]; if (pr) { Object.assign(f.options, pr.options || {}); if (pr.source) f.source = pr.source; f.profileApplied = true; } } emit('files'); ctx.rerender(); ctx.toast('Wczytano konfiguracje importu'); } catch (e) { ctx.toast('Niepoprawny plik konfiguracji'); } });
}
