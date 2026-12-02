import { esc, kindTag } from '../util.js';
import { head, needData, wireCommon, codeBlock } from './_common.js';
export function render(ctx) {
  const nd = needData(ctx, 'katalog miar DAX'); if (nd) return head('Miary DAX', '') + nd;
  const X = ctx.D.dax; const f = ctx.state.ui.daxFilter || { cat: '', q: '' };
  const cats = [...new Set(X.measures.map(m => m.category))];
  const list = X.measures.filter(m => (!f.cat || m.category === f.cat) && (!f.q || (m.business + ' ' + m.technical + ' ' + m.description).toLowerCase().includes(f.q.toLowerCase())));
  const script = X.measures.map(m => `// ${m.business} — ${m.description}\n${m.technical} =\n${m.dax}`).join('\n\n');
  return `${head('Miary DAX', `${kindTag('rekomendacja')} ${X.measures.length} miar wygenerowanych na podstawie wykrytych kolumn liczbowych, dat i wymiarów. Miary są oddzielone od kolumn obliczeniowych. ${esc(X.note || '')}`)}
  <div class="row"><label class="field"><span>Kategoria</span><select class="input" id="daxCat"><option value="">wszystkie (${X.measures.length})</option>${cats.map(c => `<option${c === f.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label class="field" style="flex:1;max-width:360px"><span>Szukaj</span><input class="input" id="daxQ" type="search" value="${esc(f.q)}" placeholder="np. sprzedaż, YoY" autocomplete="off"></label><p class="small muted" style="align-self:flex-end">Wyświetlono ${list.length}</p></div>
  <section class="stack">${list.slice(0, 120).map((m, i) => `<details class="acc"><summary><strong>${esc(m.business)}</strong><span class="chip">${esc(m.category)}</span><span class="small muted mono">${esc(m.technical)}</span><svg class="ic chev" width="16" height="16" aria-hidden="true"><use href="#i-chev"/></svg></summary><div class="acc-body">
    <p>${esc(m.description)}</p>${codeBlock(`${m.technical} =\n${m.dax}`, 'dx' + i)}
    <dl class="kv"><dt>Tabela miar</dt><dd>${esc(m.table)}</dd><dt>Format</dt><dd class="mono">${esc(m.format)}</dd><dt>Wymagane</dt><dd>${esc(m.requires)}</dd><dt>Założenia</dt><dd>${esc(m.assumptions || '—')}</dd><dt>Interpretacja</dt><dd>${esc(m.interpretation)}</dd><dt>Walidacja</dt><dd>${esc(m.validation)}</dd></dl></div></details>`).join('')}${list.length > 120 ? `<p class="muted">Pokazano 120 z ${list.length} — zawęź filtr.</p>` : ''}${!list.length ? '<p class="muted">Brak miar dla filtra.</p>' : ''}</section>
  <section class="card"><div class="card-head"><h2>Kolumny obliczeniowe (${X.calcCols.length})</h2><p>Liczone przy odświeżeniu, zajmują pamięć — tylko gdy potrzebne do filtrowania lub osi</p></div>${X.calcCols.length ? X.calcCols.map((c, i) => `<p><strong>${esc(c.business)}</strong> <span class="small muted">(${esc(c.table)}) — ${esc(c.why)}</span></p>${codeBlock(c.dax, 'cc' + i)}`).join('') : '<p class="muted">Nie są potrzebne — wszystko liczone w Power Query lub miarach.</p>'}</section>
  <section class="card"><div class="card-head"><h2>Wszystkie miary jednym skryptem</h2></div>${codeBlock(script, 'daxall')}</section>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx); const c = root.querySelector('#daxCat'), q = root.querySelector('#daxQ'); if (!c) return;
  const upd = () => { ctx.state.ui.daxFilter = { cat: c.value, q: q.value }; ctx.rerender(); setTimeout(() => { const n = document.querySelector('#daxQ'); if (n && document.activeElement !== n && q === document.activeElement) n.focus(); }, 0); };
  c.addEventListener('change', upd); q.addEventListener('change', upd);
}
