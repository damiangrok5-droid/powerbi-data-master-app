import { esc, icon, confBadge, kindTag, fmtInt } from '../util.js';
import { head, needData, wireCommon, tableLabel, roleChip } from './_common.js';
import { emit } from '../state.js';
const SEV = { 'wysokie': 'bad', 'średnie': 'warn', 'niskie': 'info' };
export function render(ctx) {
  const nd = needData(ctx, 'analizę grain'); if (nd) return head('Poziom szczegółowości', '') + nd;
  const D = ctx.D;
  const cats = {}; for (const r of D.risks) (cats[r.category] = cats[r.category] || []).push(r);
  return `${head('Poziom szczegółowości', `Grain każdej tabeli wyznaczony z danych: szukamy najmniejszej kombinacji kolumn (do 3), która jednoznacznie identyfikuje wiersz. ${kindTag('fakt')} kombinacje i przykłady pochodzą z danych; opis grain to ${kindTag('rekomendacja')} — możesz go poprawić.`)}
  <section class="stack">${D.tables.map(t => { const g = D.grains[t.id]; return `<div class="card" data-t="${esc(t.id)}"><div class="card-head"><h3 style="min-width:0;overflow-wrap:anywhere">${esc(tableLabel(t))} ${roleChip(D.sem[t.id].role)}</h3>${g.confirmed ? '<span class="chip chip-ok"><span class="dot"></span>potwierdzone</span>' : confBadge(g.conf)}</div>
    <p style="font-size:17px">${esc(g.text)}</p>${g.after ? `<p class="muted">${esc(g.after)}</p>` : ''}
    <dl class="kv" style="margin-top:12px"><dt>Unikalne kombinacje</dt><dd class="mono">${g.combo ? t.grain.combos.map(cb => esc(cb.join(' + '))).join('<br>') : '<span class="chip chip-warn">nie znaleziono</span>'}</dd><dt>Poziom czasu</dt><dd>${esc(g.timeLevel || '—')}</dd><dt>Wymiary w tabeli</dt><dd>${esc(g.entities.join(', ') || '—')}</dd><dt>Sprawdzono</dt><dd class="num">${fmtInt(t.grain.rowsChecked)} wierszy${g.sampled ? ' (próbka)' : ''}; kandydaci: ${esc(t.grain.candidates.join(', '))}</dd>${g.bestNonUnique && g.bestNonUnique.example ? `<dt>Najbliższa kombinacja</dt><dd>${esc(g.bestNonUnique.columns.join(' + '))} — ${fmtInt(g.bestNonUnique.duplicateKeys)} powtórzeń, np. ${esc(g.bestNonUnique.example.key.join(' | '))} × ${g.bestNonUnique.example.count}</dd>` : ''}</dl>
    <div class="row" style="margin-top:12px"><label class="field" style="flex:1;min-width:220px"><span>Twój opis grain (opcjonalnie)</span><input class="input" data-grain value="${esc(g.confirmed ? g.text : '')}" placeholder="np. jeden rekord na klienta i miesiąc" autocomplete="off"></label><button class="btn btn-sm" data-confirm>${icon('check', 16)}${g.confirmed ? 'Zapisz' : 'Potwierdź'}</button>${g.confirmed ? '<button class="btn btn-sm btn-ghost" data-reset>Przywróć propozycję</button>' : ''}</div></div>`; }).join('')}</section>
  <section class="card"><div class="card-head"><h2>Ryzyka łączenia tabel (${D.risks.length})</h2><p>Każde z przykładem z danych i rozwiązaniem</p></div>
    ${Object.keys(cats).length ? Object.entries(cats).map(([cat, rs]) => `<details class="acc" ${rs.some(r => r.severity === 'wysokie') ? 'open' : ''}><summary><strong>${esc(cat)}</strong><span class="chip chip-${SEV[rs[0].severity]}">${rs.length}</span>${icon('chev', 16).replace('class="ic"', 'class="ic chev"')}</summary><div class="acc-body">${rs.map(r => `<div class="card-mini risk ${esc(r.severity)}"><h4>${esc(r.tables.join(' ↔ '))} <span class="chip chip-${SEV[r.severity]}">${esc(r.severity)}</span></h4><p>${kindTag('fakt')} ${esc(r.example)}</p><p class="fix">${kindTag('rekomendacja')} ${esc(r.fix)}</p></div>`).join('')}</div></details>`).join('') : '<p class="muted">Nie wykryto ryzyk.</p>'}
  </section>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  const dec = ctx.state.project.overrides.decisions;
  root.querySelectorAll('[data-t]').forEach(card => {
    const tid = card.dataset.t;
    card.querySelector('[data-confirm]').addEventListener('click', () => { const v = card.querySelector('[data-grain]').value.trim() || ctx.D.grains[tid].auto; ctx.state.project.overrides.grain[tid] = v; dec['q:grain:' + tid] = { answer: 'potwierdzone', note: v }; ctx.recompute(); emit('grain'); ctx.rerender(); ctx.toast('Zapisano poziom szczegółowości'); });
    const r = card.querySelector('[data-reset]'); if (r) r.addEventListener('click', () => { delete ctx.state.project.overrides.grain[tid]; delete dec['q:grain:' + tid]; ctx.recompute(); emit('grain'); ctx.rerender(); });
  });
}
