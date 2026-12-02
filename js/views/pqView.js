import { esc, icon, kindTag } from '../util.js';
import { head, needData, wireCommon, codeBlock } from './_common.js';
export function render(ctx) {
  const nd = needData(ctx, 'kroki Power Query'); if (nd) return head('Power Query', '') + nd;
  const P = ctx.D.pq; const sel = ctx.state.ui.pqTarget && P.queries.find(q => q.target === ctx.state.ui.pqTarget) ? ctx.state.ui.pqTarget : P.queries[0].target;
  const q = P.queries.find(x => x.target === sel); const qi = P.queries.indexOf(q);
  return `${head('Power Query', `${kindTag('rekomendacja')} Kroki transformacji dla każdej tabeli docelowej: instrukcja w interfejsie Power BI Desktop, powód, wpływ na wydajność oraz kod M do wklejenia w Edytorze zaawansowanym.`)}
  <section class="card"><div class="card-head"><h2>Parametry</h2><p>Utwórz je w Narzędzia główne → Zarządzaj parametrami</p></div>${P.params.map((p, i) => `<p><strong class="mono">${esc(p.name)}</strong> — ${esc(p.why)}</p>${codeBlock(p.m, 'pqp' + i)}`).join('')}${P.notes.length ? `<ul class="list notes" style="margin-top:12px">${P.notes.map(n => `<li><span class="sev info"></span>${esc(n)}</li>`).join('')}</ul>` : ''}</section>
  <label class="field" style="max-width:420px"><span>Tabela docelowa</span><select class="input" id="pqPick">${P.queries.map(x => `<option${x.target === sel ? ' selected' : ''}>${esc(x.target)}</option>`).join('')}</select></label>
  <section class="card"><div class="card-head"><h2>${esc(q.target)}</h2>${q.input ? `<p>Wejście: ${esc(q.input)} → wyjście: ${esc(q.output)}</p>` : ''}</div>
    <ol class="steps-flow plan">${q.steps.map(s => `<li><div><strong>${esc(s.title)}</strong><p class="small">${icon('info', 14)} ${esc(s.ui)}</p><p class="small muted">Dlaczego: ${esc(s.why)} · wpływ na wydajność: ${esc(s.perf || 'niski')}${s.io ? ' · ' + esc(s.io) : ''}</p>${s.id ? `<p class="small mono muted">krok M: ${esc(s.id)}</p>` : ''}</div></li>`).join('')}</ol>
    <h3 style="margin-top:18px">Kod M</h3>${codeBlock(q.m, 'pqm' + qi)}
    ${q.checklist && q.checklist.length ? `<h3 style="margin-top:18px">Lista transformacji</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Transformacja</th><th>Stan</th><th>Uwagi</th></tr></thead><tbody>${q.checklist.map(c => `<tr><td>${esc(c[0])}</td><td>${c[1] ? '<span class="chip chip-ok">w krokach</span>' : '<span class="chip">nie dotyczy</span>'}</td><td class="small muted">${c[1] ? '' : esc(c[2] || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}
  </section>
  <section class="card"><div class="card-head"><h2>Cały skrypt</h2><p>Wszystkie zapytania po kolei (każde wklej jako osobne zapytanie puste)</p></div>${codeBlock(P.queries.map(x => `// ===== ${x.target} =====\n${x.m}`).join('\n\n'), 'pqall')}</section>`;
}
export function mount(root, ctx) { wireCommon(root, ctx); const s = root.querySelector('#pqPick'); if (s) s.addEventListener('change', () => { ctx.state.ui.pqTarget = s.value; ctx.rerender(); }); }
