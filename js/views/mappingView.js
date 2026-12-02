import { esc, icon, confBadge, kindTag, fmtPct } from '../util.js';
import { head, needData, wireCommon } from './_common.js';
import { emit } from '../state.js';
export function render(ctx) {
  const nd = needData(ctx, 'mapowanie kolumn'); if (nd) return head('Mapowanie kolumn', '') + nd;
  const D = ctx.D; const showAll = ctx.state.ui.mapAll;
  const groups = D.mappings.filter(g => showAll || g.crossTable);
  return `${head('Mapowanie kolumn', `Kolumny o tym samym znaczeniu w różnych tabelach — dopasowane po nazwie, słowniku pojęć i nakładaniu wartości. ${kindTag('rekomendacja')} Zatwierdź, odrzuć lub popraw nazwę standardową; zmiany od razu trafiają do modelu i kodu Power Query.`)}
  <div class="row"><div class="seg" role="group" aria-label="Zakres"><button aria-pressed="${!showAll}" data-all="0">Między tabelami (${D.mappings.filter(g => g.crossTable).length})</button><button aria-pressed="${!!showAll}" data-all="1">Wszystkie kolumny (${D.mappings.length})</button></div></div>
  ${groups.length ? groups.map(g => `<section class="card" data-group="${esc(g.id)}"><div class="card-head"><label class="field" style="flex:1;max-width:340px"><span>Nazwa standardowa</span><input class="input mono" data-std value="${esc(g.std)}" autocomplete="off"></label><div class="row">${g.members.some(m => m.needsConfirm) ? '<span class="chip chip-warn">wymaga potwierdzenia</span>' : '<span class="chip chip-ok">pewne</span>'}<button class="btn btn-sm" data-approve-all>${icon('check', 16)}Zatwierdź grupę</button></div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tabela źródłowa</th><th>Kolumna źródłowa</th><th>Typ danych</th><th>Znaczenie biznesowe</th><th>Reguła transformacji</th><th>Pewność</th><th>Przykłady</th><th>Status</th></tr></thead><tbody>
    ${g.members.map(m => `<tr data-map="${esc(m.id)}"><td>${esc(m.table)}</td><td><strong>${esc(m.column)}</strong>${m.std !== m.column ? `<br><span class="small muted mono">→ ${esc(m.std)}</span>` : ''}</td><td class="small">${esc(m.typeLabel)}<br><span class="muted">rozpoznany: ${esc(m.detected)}</span></td><td class="small">${esc(m.meaning)}</td><td class="small">${esc(m.rule)}</td><td>${confBadge(m.confidence)}${m.overlap != null ? `<br><span class="small muted">nakładanie wartości ${fmtPct(m.overlap, 0)}</span>` : ''}</td><td class="small">${m.examples.map(esc).join(', ')}</td>
      <td><div class="seg" role="group" aria-label="Status mapowania ${esc(m.column)}"><button aria-pressed="${m.status === 'zatwierdzone'}" data-st="zatwierdzone" aria-label="Zatwierdź">${icon('check', 16)}</button><button aria-pressed="${m.status === 'odrzucone'}" data-st="odrzucone" aria-label="Odrzuć">${icon('x', 16)}</button></div><div class="small muted">${esc(m.status)}${m.needsConfirm && m.status === 'proponowane' ? ' · do potwierdzenia' : ''}</div></td></tr>`).join('')}
    </tbody></table></div></section>`).join('') : '<div class="card"><p class="muted">Nie znaleziono kolumn o podobnym znaczeniu w różnych tabelach.</p></div>'}`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  root.querySelectorAll('[data-all]').forEach(b => b.addEventListener('click', () => { ctx.state.ui.mapAll = b.dataset.all === '1'; ctx.rerender(); }));
  const M = ctx.state.project.overrides.mappings;
  const commit = () => { ctx.recompute(); emit('mapping'); ctx.rerender(); };
  root.querySelectorAll('[data-group]').forEach(sec => {
    const ids = [...sec.querySelectorAll('[data-map]')].map(tr => tr.dataset.map);
    sec.querySelector('[data-std]').addEventListener('change', (e) => { const v = e.target.value.trim(); if (!v) return; for (const id of ids) M[id] = Object.assign({}, M[id], { std: v, status: (M[id] && M[id].status) || 'zatwierdzone' }); commit(); ctx.toast('Zmieniono nazwę standardową na ' + v); });
    sec.querySelector('[data-approve-all]').addEventListener('click', () => { for (const id of ids) M[id] = Object.assign({}, M[id], { status: 'zatwierdzone' }); commit(); });
    sec.querySelectorAll('[data-map]').forEach(tr => tr.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => { const cur = M[tr.dataset.map] || {}; const st = cur.status === b.dataset.st ? undefined : b.dataset.st; M[tr.dataset.map] = Object.assign({}, cur, { status: st }); if (!st) delete M[tr.dataset.map].status; commit(); })));
  });
}
