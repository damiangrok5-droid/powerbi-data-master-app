import { esc, kindTag } from '../util.js';
import { head, needData, wireCommon } from './_common.js';
export function render(ctx) {
  const nd = needData(ctx, 'porównanie architektur'); if (nd) return head('Architektura', '') + nd;
  const A = ctx.D.arch;
  const total = (v) => A.criteria.reduce((s, c) => s + v.scores[c][0], 0);
  return `${head('Architektura', `Trzy warianty wdrożenia ocenione w 10 kryteriach (1–5, im więcej, tym lepiej). Rekomendacja wynika z reguły opartej na wolumenie, liczbie źródeł i Twoich odpowiedziach.`)}
  <section class="card rec-card"><div class="card-head"><h2>Rekomendowany wariant ${esc(A.recommended)}: ${esc(A.variants.find(v => v.id === A.recommended).name)}</h2>${kindTag('rekomendacja')}</div>
    <p>Powody: ${esc(A.why.join('; '))}.</p><p class="small muted">Reguła: ${esc(A.rule)}</p>
    ${A.assumptions.length ? `<ul class="list notes" style="margin-top:10px">${A.assumptions.map(a => `<li>${kindTag('zalozenie')} ${esc(a)}</li>`).join('')}</ul>` : ''}</section>
  <div class="grid g3">${A.variants.map(v => `<div class="card${v.id === A.recommended ? ' selected-card' : ''}"><div class="card-head"><h3>${esc(v.id)}. ${esc(v.name)}</h3>${v.id === A.recommended ? '<span class="chip chip-accent">rekomendowany</span>' : ''}</div><p class="small">${esc(v.stack)}</p><p class="small muted">${esc(v.fit)}</p><ol class="small" style="margin:8px 0 0 18px">${v.layers.map(l => `<li>${esc(l)}</li>`).join('')}</ol><p style="margin-top:10px"><strong class="num">${total(v)}</strong> <span class="small muted">/ ${A.criteria.length * 5} pkt</span></p></div>`).join('')}</div>
  <section class="card"><div class="card-head"><h2>Macierz oceny</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kryterium</th>${A.variants.map(v => `<th>${esc(v.id)}. ${esc(v.name)}</th>`).join('')}</tr></thead><tbody>${A.criteria.map(c => `<tr><td>${esc(c)}</td>${A.variants.map(v => { const [s, n] = v.scores[c]; return `<td><span class="rating" aria-label="${s} z 5">${'●'.repeat(s)}<span class="off">${'●'.repeat(5 - s)}</span></span> <span class="num">${s}</span>${n ? `<br><span class="small muted">${esc(n)}</span>` : ''}</td>`; }).join('')}</tr>`).join('')}<tr><td><strong>Suma</strong></td>${A.variants.map(v => `<td><strong class="num">${total(v)}</strong></td>`).join('')}</tr></tbody></table></div></section>`;
}
export function mount(root, ctx) { wireCommon(root, ctx); }
