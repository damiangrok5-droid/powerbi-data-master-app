import { esc, icon, fmtBytes, fmtInt, table } from '../util.js';
import { head, wireCommon, roleChip } from './_common.js';
import { emit } from '../state.js';
export function render(ctx) {
  const p = ctx.state.project, D = ctx.D;
  if (!p.files.length) return `${head('Lista źródeł', 'Katalog plików i grup źródeł.')}<div class="card"><p class="muted">Brak plików. <a href="#/import">Przejdź do importu</a>.</p></div>`;
  const groups = {}; for (const f of p.files) (groups[f.source || 'Bez grupy'] = groups[f.source || 'Bez grupy'] || []).push(f);
  return `${head('Lista źródeł', 'Pliki pogrupowane według źródeł danych. Nazwę grupy zmienisz w polu obok — zmiana obejmie wszystkie pliki w grupie.')}
  ${Object.entries(groups).map(([g, fs]) => `<section class="card"><div class="card-head"><label class="field" style="flex:1;max-width:360px"><span>Grupa źródeł</span><input class="input" data-group="${esc(g)}" value="${esc(g === 'Bez grupy' ? '' : g)}" placeholder="Bez grupy" autocomplete="off"></label><span class="muted small">${fs.length} plików · ${fmtBytes(fs.reduce((a, f) => a + f.size, 0))}</span></div>
    ${table(['Plik', 'Typ', 'Rozmiar', 'Kodowanie', 'Separator', 'Arkusze/tabele', 'Tabele po imporcie', 'Wiersze', 'Rola', 'Status'], fs.map(f => { const ts = D ? D.tables.filter(t => t.fileId === f.id) : []; return [esc(f.name), esc(f.ext.toUpperCase()), `<span class="num">${fmtBytes(f.size)}</span>`, esc(f.detectedEncoding || (f.options.encoding !== 'auto' ? f.options.encoding : '—')), esc(f.detectedSeparator === '\t' ? 'tab' : f.detectedSeparator || '—'), esc(f.sheets ? f.sheets.filter(s => s.selected).map(s => s.name).join(', ') : '—'), ts.length ? ts.map(t => esc(t.sheet)).join(', ') : '<span class="muted">nie analizowano</span>', `<span class="num">${ts.length ? fmtInt(ts.reduce((a, t) => a + t.rowCount, 0)) : '—'}</span>`, ts.map(t => roleChip(D.sem[t.id].role)).join(' '), esc(f.status + (f.stored ? '' : ' · bez kopii w przeglądarce'))]; }))}</section>`).join('')}`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  root.querySelectorAll('[data-group]').forEach(inp => inp.addEventListener('change', () => { const old = inp.dataset.group; for (const f of ctx.state.project.files) if ((f.source || 'Bez grupy') === old) f.source = inp.value.trim(); ctx.recompute(); emit('files'); ctx.rerender(); }));
}
