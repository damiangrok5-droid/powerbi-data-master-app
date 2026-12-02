import { esc, icon, fmtInt } from '../util.js';
import { head, needData, wireCommon } from './_common.js';
import { buildDoc, exportXlsx, exportCsv, exportJson, exportMarkdown, exportHtml, exportPdf } from '../export.js';
export function render(ctx) {
  const nd = needData(ctx, 'dokumentację'); if (nd) return head('Eksport dokumentacji', '') + nd;
  const S = buildDoc(ctx.state.project, ctx.D);
  const F = [['xlsx', 'Excel (XLSX)', 'Każda sekcja w osobnym arkuszu + arkusz z kodem M', 'table'], ['json', 'JSON', 'Pełna struktura: sekcje, model, Power Query, DAX, decyzje', 'code'], ['md', 'Markdown', 'Do repozytorium lub wiki — tabele i bloki kodu', 'file'], ['html', 'HTML', 'Samodzielny dokument z diagramem (otwórz diagram przed eksportem)', 'file'], ['pdf', 'PDF (wydruk)', 'Okno drukowania przeglądarki → „Zapisz jako PDF”', 'download']];
  return `${head('Eksport dokumentacji', 'Pliki powstają w przeglądarce i trafiają prosto na Twój dysk — nic nie jest wysyłane na serwer.')}
  ${ctx.state.project.demo ? '<div class="card"><p>Eksport zawiera znacznik <strong>DANE DEMONSTRACYJNE</strong>.</p></div>' : ''}
  <div class="grid g3">${F.map(([k, l, d, ic]) => `<button class="card export-card" data-exp="${k}"><span class="ic-wrap">${icon(ic, 22)}</span><strong>${l}</strong><span class="small muted">${d}</span></button>`).join('')}</div>
  <section class="card"><div class="card-head"><h2>CSV — wybrana sekcja</h2><p>Separator średnik, kodowanie UTF-8 z BOM (poprawnie otwiera się w polskim Excelu)</p></div>
  <div class="row"><select class="input" id="csvSec" aria-label="Sekcja do CSV">${S.map(s => `<option value="${s.id}">${esc(s.title)} (${fmtInt(s.rows.length)})</option>`).join('')}</select><button class="btn" id="csvGo">${icon('download')}Pobierz CSV</button></div></section>
  <section class="card"><div class="card-head"><h2>Zawartość dokumentacji</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sekcja</th><th class="n">Pozycje</th></tr></thead><tbody>${S.map(s => `<tr><td>${esc(s.title)}</td><td class="n">${fmtInt(s.rows.length)}</td></tr>`).join('')}<tr><td>Kod Power Query (M)</td><td class="n">${ctx.D.pq.queries.length}</td></tr></tbody></table></div></section>
  <section class="card"><div class="card-head"><h2>Projekt</h2><p>Zapis projektu (konfiguracja, decyzje, układ diagramu) do ponownego otwarcia</p></div><button class="btn" id="prjOpen">${icon('folder')}Projekty i eksport JSON projektu</button></section>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx); if (!ctx.D) return;
  const P = ctx.state.project, D = ctx.D;
  const fn = { xlsx: exportXlsx, json: exportJson, md: exportMarkdown, html: exportHtml, pdf: exportPdf };
  root.querySelectorAll('[data-exp]').forEach(b => b.addEventListener('click', () => { try { fn[b.dataset.exp](P, D); ctx.toast(b.dataset.exp === 'pdf' ? 'Otwieram okno drukowania' : 'Pobrano plik'); } catch (e) { console.error(e); ctx.toast('Błąd eksportu: ' + e.message); } }));
  root.querySelector('#csvGo').addEventListener('click', () => { exportCsv(P, D, root.querySelector('#csvSec').value); ctx.toast('Pobrano CSV'); });
  root.querySelector('#prjOpen').addEventListener('click', () => ctx.openProjects());
}
