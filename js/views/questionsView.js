import { esc, kindTag, icon } from '../util.js';
import { head, needData, wireCommon } from './_common.js';
import { emit } from '../state.js';
export function render(ctx) {
  const nd = needData(ctx, 'pytania i decyzje'); if (nd) return head('Pytania i decyzje', '') + nd;
  const Q = ctx.D.questions; const f = ctx.state.ui.qFilter || 'otwarte';
  const list = Q.filter(q => f === 'wszystkie' || (f === 'otwarte' ? !q.answer : f === 'krytyczne' ? q.critical && !q.answer : !!q.answer));
  const cats = [...new Set(list.map(q => q.category))];
  const open = Q.filter(q => !q.answer).length, crit = Q.filter(q => q.critical && !q.answer).length;
  return `${head('Pytania i decyzje', `Aplikacja pyta tylko o to, czego nie da się ustalić z danych. Każda odpowiedź to ${kindTag('decyzja')} — zapisuje się w projekcie i od razu zmienia model, kod Power Query, miary, architekturę i plan.`)}
  <div class="seg" role="group" aria-label="Filtr pytań">${[['otwarte', `Otwarte (${open})`], ['krytyczne', `Krytyczne (${crit})`], ['rozstrzygniete', `Rozstrzygnięte (${Q.length - open})`], ['wszystkie', `Wszystkie (${Q.length})`]].map(([k, l]) => `<button data-f="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>
  ${list.length ? cats.map(c => `<section><div class="card-head"><h2>${esc(c)}</h2></div><div class="stack">${list.filter(q => q.category === c).map(q => `<div class="card" data-q="${esc(q.id)}"><div class="card-head"><h3>${esc(q.text)}</h3>${q.critical ? '<span class="chip chip-bad">krytyczne</span>' : ''}${q.answer ? '<span class="chip chip-ok">rozstrzygnięte</span>' : ''}</div>
    <p class="small muted">${esc(q.context)}${q.affects ? ' · wpływa na: ' + esc(q.affects) : ''}</p>
    <div class="opt-group" role="group" aria-label="Odpowiedzi">${q.options.map(o => `<button class="btn btn-sm${q.answer === o ? ' btn-primary' : ''}" data-opt="${esc(o)}" aria-pressed="${q.answer === o}">${q.answer === o ? icon('check', 14) : ''}${esc(o)}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><input class="input" data-note value="${esc(q.note)}" placeholder="Notatka lub własna odpowiedź" aria-label="Notatka" style="flex:1;min-width:200px" autocomplete="off">${q.answer ? '<button class="btn btn-sm btn-ghost" data-clear>Cofnij decyzję</button>' : ''}</div></div>`).join('')}</div></section>`).join('') : `<div class="card"><p class="muted">${f === 'otwarte' ? 'Wszystkie pytania rozstrzygnięte.' : 'Brak pytań w tym filtrze.'}</p></div>`}`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  root.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { ctx.state.ui.qFilter = b.dataset.f; ctx.rerender(); }));
  const dec = ctx.state.project.overrides.decisions;
  const commit = (msg) => { ctx.recompute(); emit('decision'); ctx.rerender(); ctx.toast(msg); };
  root.querySelectorAll('[data-q]').forEach(card => {
    const id = card.dataset.q; const note = card.querySelector('[data-note]');
    card.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', () => { dec[id] = { answer: b.dataset.opt, note: note.value.trim(), at: new Date().toISOString() }; commit('Zapisano decyzję — rekomendacje przeliczone'); }));
    note.addEventListener('change', () => { const cur = dec[id] || {}; dec[id] = Object.assign({}, cur, { note: note.value.trim(), answer: cur.answer || (note.value.trim() ? 'inna (w notatce)' : null) }); if (!dec[id].answer) delete dec[id]; commit('Zapisano notatkę'); });
    const cl = card.querySelector('[data-clear]'); if (cl) cl.addEventListener('click', () => { delete dec[id]; commit('Cofnięto decyzję'); });
  });
}
