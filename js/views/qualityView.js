import { esc, fmtInt, kindTag } from '../util.js';
import { head, needData, wireCommon, tableLabel, scoreHtml } from './_common.js';
import { qualityLabel } from '../quality.js';
export function render(ctx) {
  const nd = needData(ctx, 'ocenę jakości'); if (nd) return head('Jakość danych', '') + nd;
  const D = ctx.D;
  const cols = []; for (const t of D.tables) t.columns.forEach((c, i) => cols.push({ t, c, q: D.quality.columns[t.id][i] }));
  cols.sort((a, b) => a.q.score - b.q.score);
  const worst = cols.filter(x => x.q.issues > 0);
  return `${head('Jakość danych', `Wskaźnik 0–100 dla każdej tabeli i kolumny z uzasadnieniem. ${kindTag('fakt')} problemy wykryte w danych; punktacja to ${kindTag('rekomendacja')} — reguła: start 100, kary za braki, niezgodne typy, niespójne formaty, duplikaty i wartości stałe.`)}
  <section class="grid g3">${D.tables.map(t => { const q = D.quality.tables[t.id]; return `<div class="card"><div class="card-head"><h3 style="min-width:0;overflow-wrap:anywhere">${esc(tableLabel(t))}</h3>${scoreHtml(q.score)}</div><p class="small muted">${esc(qualityLabel(q.score))} · ${fmtInt(t.rowCount)} wierszy · ${q.issues} problemów</p><ul class="list notes" style="margin-top:10px">${q.notes.map(n => `<li><span class="sev ${n.sev}"></span><span>${esc(n.txt)}</span></li>`).join('')}</ul></div>`; }).join('')}</section>
  <section class="card"><div class="card-head"><h2>Kolumny wymagające uwagi (${worst.length})</h2><p>Od najniższej oceny</p></div>
  ${worst.length ? `<div class="tbl-wrap" style="max-height:60vh"><table class="tbl"><thead><tr><th>Tabela</th><th>Kolumna</th><th class="n">Ocena</th><th>Uzasadnienie</th></tr></thead><tbody>${worst.map(x => `<tr><td>${esc(tableLabel(x.t))}</td><td><strong>${esc(x.c.name)}</strong></td><td class="n">${scoreHtml(x.q.score)}</td><td class="small">${x.q.notes.filter(n => n.sev !== 'ok').map(n => `${esc(n.txt)}${n.pts ? ` <span class="muted">(−${n.pts})</span>` : ''}`).join('<br>')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Wszystkie kolumny bez wykrytych problemów.</p>'}</section>`;
}
export function mount(root, ctx) { wireCommon(root, ctx); }
