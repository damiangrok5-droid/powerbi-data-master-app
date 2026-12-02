import { esc, TYPE_LABEL, fmtInt } from '../util.js';
import { head, needData, wireCommon, tablePicker, tableLabel } from './_common.js';
export function render(ctx) {
  const nd = needData(ctx, 'podgląd'); if (nd) return head('Podgląd danych', '') + nd;
  const D = ctx.D; const sel = ctx.state.ui.previewTable && D.tables.find(t => t.id === ctx.state.ui.previewTable) ? ctx.state.ui.previewTable : D.tables[0].id;
  const t = D.tables.find(x => x.id === sel);
  const rows = t.preview;
  return `${head('Podgląd danych', 'Pierwsze 200 wierszy po zastosowaniu ustawień importu. Typy kolumn rozpoznane z pełnych danych.')}
  <div class="toolbar">${tablePicker(D, sel)}<label class="field" style="max-width:280px"><span>Filtr w podglądzie</span><input class="input" type="search" id="pf" placeholder="Szukaj" autocomplete="off" enterkeyhint="search"></label></div>
  <p class="small muted" role="status" id="pStatus">${esc(tableLabel(t))}: ${fmtInt(t.rowCount)} wierszy × ${t.colCount} kolumn${t.skippedTop ? ` · pominięto ${t.skippedTop} wierszy nad nagłówkiem` : ''}${t.emptyRowsRemoved ? ` · usunięto ${t.emptyRowsRemoved} pustych` : ''}</p>
  <div class="tbl-wrap" style="max-height:70vh"><table class="tbl compact" id="ptbl"><thead><tr><th class="n">#</th>${t.columns.map(c => `<th title="${esc(TYPE_LABEL[c.detected])}">${esc(c.name)}<br><span class="small muted" style="font-weight:400">${esc(TYPE_LABEL[c.detected] || c.detected)}</span></th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr><td class="n muted">${i + 1}</td>${r.map(v => `<td>${v == null ? '<span class="null">∅</span>' : esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  const p = root.querySelector('#tablePick'); if (p) p.addEventListener('change', () => { ctx.state.ui.previewTable = p.value; ctx.rerender(); });
  const f = root.querySelector('#pf'); if (f) f.addEventListener('input', () => { const q = f.value.toLowerCase(); let n = 0; root.querySelectorAll('#ptbl tbody tr').forEach(tr => { const show = !q || tr.textContent.toLowerCase().includes(q); tr.hidden = !show; if (show) n++; }); root.querySelector('#pStatus').textContent = q ? `${n} pasujących wierszy w podglądzie` : root.querySelector('#pStatus').textContent; });
}
