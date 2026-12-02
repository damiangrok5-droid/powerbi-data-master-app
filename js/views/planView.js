import { esc, kindTag } from '../util.js';
import { head, needData, wireCommon } from './_common.js';
export function render(ctx) {
  const nd = needData(ctx, 'plan wdrożenia'); if (nd) return head('Plan wdrożenia', '') + nd;
  const D = ctx.D; const P = D.plan; const done = ctx.state.project.overrides.planDone || {};
  const nDone = P.steps.filter(s => done[s.n]).length;
  const open = D.questions.filter(q => !q.answer), decided = D.questions.filter(q => q.answer);
  return `${head('Plan wdrożenia', `${kindTag('rekomendacja')} ${P.steps.length} kroków od inwentaryzacji do publikacji, dopasowanych do wykrytych danych. Odhaczaj wykonane kroki — postęp zapisuje się w projekcie.`)}
  <div class="meter" aria-label="Postęp ${nDone} z ${P.steps.length}"><span style="width:${Math.round(nDone / P.steps.length * 100)}%"></span></div><p class="small muted">Wykonano ${nDone} z ${P.steps.length}</p>
  <ol class="steps-flow plan">${P.steps.map(s => `<li${done[s.n] ? ' class="done"' : ''}><div style="flex:1;min-width:0"><div class="row" style="justify-content:space-between"><strong>${s.n}. ${esc(s.title)}</strong><label class="small"><input type="checkbox" data-done="${s.n}"${done[s.n] ? ' checked' : ''}> wykonane</label></div>
    <p class="small">${esc(s.goal)}</p><ul class="small" style="margin:6px 0 0 18px">${s.actions.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
    <dl class="kv small" style="margin-top:8px"><dt>Rezultat</dt><dd>${esc(s.result)}</dd><dt>Zależności</dt><dd>${esc(s.deps)}</dd><dt>Ryzyka</dt><dd>${esc(s.risks)}</dd><dt>Kryterium akceptacji</dt><dd>${esc(s.acc)}</dd></dl></div></li>`).join('')}</ol>
  <section class="card"><div class="card-head"><h2>Testy poprawności (${P.tests.length})</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Test</th><th>Oczekiwany wynik</th><th>Jak sprawdzić</th><th>Rodzaj</th></tr></thead><tbody>${P.tests.map(t => `<tr><td>${esc(t.test)}</td><td class="small">${esc(t.expected)}</td><td class="small">${esc(t.how)}</td><td><span class="chip">${esc(t.kind)}</span></td></tr>`).join('')}</tbody></table></div></section>
  <div class="grid g2"><section class="card"><div class="card-head"><h2>Ryzyka (${D.risks.length})</h2></div><ul class="list notes">${D.risks.slice(0, 12).map(r => `<li><span class="sev ${r.severity === 'wysokie' ? 'bad' : r.severity === 'średnie' ? 'warn' : 'info'}"></span><span><strong>${esc(r.category)}</strong> — ${esc(r.tables.join(', '))}</span></li>`).join('')}${D.risks.length > 12 ? `<li class="muted"><a href="#/grain">Wszystkie ryzyka →</a></li>` : ''}</ul></section>
  <section class="card"><div class="card-head"><h2>Decyzje</h2><p>${decided.length} podjętych, ${open.length} otwartych</p></div><ul class="list notes">${decided.slice(0, 8).map(q => `<li><span class="sev ok"></span><span>${esc(q.text)} → <strong>${esc(q.answer)}</strong></span></li>`).join('')}${open.filter(q => q.critical).slice(0, 6).map(q => `<li><span class="sev bad"></span><span>${esc(q.text)}</span></li>`).join('')}</ul><a class="btn btn-sm" href="#/questions" style="margin-top:10px">Przejdź do decyzji</a></section></div>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  root.querySelectorAll('[data-done]').forEach(c => c.addEventListener('change', () => { const o = ctx.state.project.overrides; o.planDone = o.planDone || {}; if (c.checked) o.planDone[c.dataset.done] = true; else delete o.planDone[c.dataset.done]; ctx.save(); ctx.rerender(); }));
}
