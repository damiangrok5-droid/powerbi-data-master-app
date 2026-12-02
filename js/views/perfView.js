import { esc, kindTag, fmtNum } from '../util.js';
import { head, needData, wireCommon } from './_common.js';
const C = { wysoki: 'bad', 'średni': 'warn', niski: 'info' };
export function render(ctx) {
  const nd = needData(ctx, 'rekomendacje wydajności'); if (nd) return head('Wydajność', '') + nd;
  const P = ctx.D.perf; const order = ['wysoki', 'średni', 'niski'];
  const recs = [...P.recs].sort((a, b) => order.indexOf(a.impact) - order.indexOf(b.impact));
  return `${head('Wydajność', 'Rekomendacje dla modelu oparte na liczbie wierszy, kardynalności kolumn i strukturze relacji. Każda z wpływem, konsekwencją i kompromisem.')}
  <section class="card"><div class="card-head"><h2>Szacowany rozmiar modelu</h2>${kindTag('zalozenie')}</div><p style="font-size:28px;font-weight:700" class="num">${P.sizeMB != null ? '≈ ' + fmtNum(P.sizeMB) + ' MB' : '—'}</p><p class="small muted">${esc(P.sizeNote)}</p></section>
  <section class="stack">${recs.map(r => `<div class="card-mini risk ${r.impact === 'wysoki' ? 'wysokie' : r.impact === 'średni' ? 'średnie' : 'niskie'}"><h4>${esc(r.title)} <span class="chip chip-${C[r.impact] || 'info'}">wpływ: ${esc(r.impact)}</span> <span class="chip">${esc(r.area)}</span></h4><p class="small">${kindTag(r.kind === 'fakt' ? 'fakt' : 'rekomendacja')} ${esc(r.basis)}</p><p class="small"><strong>Konsekwencja:</strong> ${esc(r.consequence)}</p><p class="small muted"><strong>Kompromis:</strong> ${esc(r.tradeoff)}</p></div>`).join('')}</section>`;
}
export function mount(root, ctx) { wireCommon(root, ctx); }
