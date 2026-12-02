// Eksport dokumentacji: XLSX, CSV, JSON, Markdown, HTML, PDF (wydruk). Wszystko lokalnie w przeglądarce.
import { download, fmtPct, TYPE_LABEL } from './util.js';
const d10 = (v) => v == null ? '' : String(v).slice(0, 10);
const pct = (x) => x == null ? '' : Math.round(x * 1000) / 10;
export function buildDoc(project, D) {
  const tl = (t) => t.fileName + (t.multiSheet ? ' / ' + t.sheet : '');
  const S = [];
  const add = (id, title, headers, rows, note) => S.push({ id, title, headers, rows, note });
  add('podsumowanie', 'Podsumowanie', ['Wskaźnik', 'Wartość'], [
    ['Projekt', project.name], ['Dane demonstracyjne', project.demo ? 'tak (syntetyczne)' : 'nie'], ['Data eksportu', new Date().toLocaleString('pl-PL')],
    ['Gotowość modelu (0–100)', D.kpi.readiness], ['Grupy źródeł', D.kpi.sources], ['Tabele źródłowe', D.kpi.tables], ['Rekordy', D.kpi.records], ['Kolumny', D.kpi.columns],
    ['Relacje w modelu', D.kpi.relations], ['Problemy jakości', D.kpi.qualityIssues], ['Zduplikowane wiersze', D.kpi.dupRows], ['Powtórzone klucze', D.kpi.dupKeys],
    ['Otwarte pytania', D.kpi.openQuestions], ['Schemat', D.model.schema], ['Rekomendowana architektura', D.arch.recommended + ' — ' + D.arch.variants.find(v => v.id === D.arch.recommended).name]]);
  add('zrodla', 'Źródła', ['Plik', 'Arkusz', 'Grupa źródeł', 'Wiersze', 'Kolumny', 'Kodowanie', 'Separator', 'Rola', 'Pewność roli %', 'Jakość'],
    D.tables.map(t => { const f = project.files.find(x => x.id === t.fileId) || {}; return [t.fileName, t.sheet || '', f.source || '', t.rowCount, t.colCount, t.encoding || '', t.separator || '', D.sem[t.id].role, pct(D.sem[t.id].roleConfidence), D.quality.tables[t.id].score]; }));
  add('profil', 'Profil kolumn', ['Tabela', 'Kolumna', 'Typ', 'Braki %', 'Unikalne', 'Unikalność %', 'Min', 'Max', 'Najczęstsze', 'Dane osobowe', 'Jakość'],
    D.tables.flatMap(t => t.columns.map((c, i) => [tl(t), c.name, TYPE_LABEL[c.detected] || c.detected, pct(c.nullPct), c.distinct, pct(c.uniquePct), c.dateMin ? d10(c.dateMin) : c.numMin ?? c.textMin ?? '', c.dateMax ? d10(c.dateMax) : c.numMax ?? c.textMax ?? '', (c.top || []).slice(0, 3).map(x => x.value + ' (' + x.count + ')').join('; '), (c.pii || []).map(p => p.kind).join(', '), (D.quality.columns[t.id] || [])[i] ? D.quality.columns[t.id][i].score : ''])));
  add('jakosc', 'Jakość danych', ['Tabela', 'Ocena', 'Uzasadnienie'], D.tables.flatMap(t => { const q = D.quality.tables[t.id]; return q.notes.length ? q.notes.map((n, k) => [tl(t), k ? '' : q.score, n.txt]) : [[tl(t), q.score, 'brak uwag']]; }));
  add('mapowanie', 'Mapowanie kolumn', ['Nazwa standardowa', 'Tabela', 'Kolumna źródłowa', 'Typ', 'Znaczenie', 'Reguła', 'Pewność %', 'Status'], D.mappings.filter(g => g.crossTable).flatMap(g => g.members.map(m => [g.std, m.table, m.column, m.typeLabel, m.meaning, m.rule, pct(m.confidence), m.status])));
  add('grain', 'Poziom szczegółowości', ['Tabela', 'Grain', 'Po przekształceniu', 'Kombinacja unikalna', 'Pewność %', 'Potwierdzony'], D.tables.map(t => { const g = D.grains[t.id]; return [tl(t), g.text, g.after || '', (g.combo || []).join(' + '), pct(g.conf), g.confirmed ? 'tak' : 'nie']; }));
  add('ryzyka', 'Ryzyka', ['Kategoria', 'Waga', 'Tabele', 'Przykład z danych', 'Rozwiązanie'], D.risks.map(r => [r.category, r.severity, r.tables.join(', '), r.example, r.fix]));
  add('tabele', 'Model — tabele docelowe', ['Tabela', 'Rodzaj', 'Przeznaczenie', 'Źródła', 'Grain', 'Klucz główny', 'Klucze obce', 'Deduplikacja', 'Historia', 'Odświeżanie', 'Wiersze', 'Pewność %'],
    D.model.targets.map(t => [t.name, t.kind, t.purpose, t.sources.join('; '), t.grain.after || t.grain.text || '', t.pk || '', t.fks.join(', '), t.dedup || '', t.history || '', t.refresh || '', t.rows ?? '', pct(t.confidence)]));
  add('kolumny_modelu', 'Model — kolumny', ['Tabela', 'Kolumna', 'Źródło', 'Typ', 'Rola', 'Usunięta'], D.model.targets.flatMap(t => t.columns.map(c => [t.name, c.name, c.source || c.calc || '', c.type, c.role || '', c.drop ? (c.dropReason || 'tak') : ''])));
  add('relacje', 'Relacje', ['Tabela nadrzędna', 'Kolumna', 'Tabela podrzędna', 'Kolumna', 'Kardynalność', 'Kierunek', 'Aktywna', 'Uzasadnienie', 'Ryzyko', 'Pochodzenie'],
    D.model.relationships.map(r => [r.from.table, r.from.column, r.to.table, r.to.column, r.cardinality, r.direction === 'both' ? 'dwukierunkowy' : 'jednokierunkowy', r.active ? 'tak' : 'nie', r.reason || '', r.risk || '', r.origin || '']));
  add('powerquery', 'Power Query — kroki', ['Tabela', 'Krok', 'Instrukcja w interfejsie', 'Powód', 'Wpływ na wydajność'], D.pq.queries.flatMap(q => q.steps.map(s => [q.target, s.title, s.ui, s.why, s.perf || ''])));
  add('dax', 'Miary DAX', ['Nazwa biznesowa', 'Nazwa techniczna', 'Kategoria', 'Opis', 'Formuła', 'Format', 'Tabela', 'Wymagane', 'Założenia', 'Walidacja'], D.dax.measures.map(m => [m.business, m.technical, m.category, m.description, m.dax, m.format, m.table, m.requires, m.assumptions || '', m.validation]));
  add('kolumny_obliczeniowe', 'Kolumny obliczeniowe DAX', ['Nazwa', 'Tabela', 'Formuła', 'Powód'], D.dax.calcCols.map(c => [c.business, c.table, c.dax, c.why]));
  add('wydajnosc', 'Wydajność', ['Obszar', 'Rekomendacja', 'Podstawa', 'Wpływ', 'Konsekwencja', 'Kompromis'], D.perf.recs.map(r => [r.area, r.title, r.basis, r.impact, r.consequence, r.tradeoff]));
  add('architektura', 'Architektura', ['Kryterium', ...D.arch.variants.map(v => v.id + '. ' + v.name)], D.arch.criteria.map(c => [c, ...D.arch.variants.map(v => v.scores[c][0] + (v.scores[c][1] ? ' — ' + v.scores[c][1] : ''))]), 'Rekomendacja: ' + D.arch.recommended + ' (' + D.arch.why.join('; ') + '). Reguła: ' + D.arch.rule);
  add('pytania', 'Pytania i decyzje', ['Kategoria', 'Pytanie', 'Krytyczne', 'Odpowiedź', 'Notatka', 'Wpływa na'], D.questions.map(q => [q.category, q.text, q.critical ? 'tak' : '', q.answer || '(otwarte)', q.note || '', q.affects || '']));
  add('plan', 'Plan wdrożenia', ['Nr', 'Krok', 'Cel', 'Działania', 'Rezultat', 'Zależności', 'Ryzyka', 'Kryterium akceptacji'], D.plan.steps.map(s => [s.n, s.title, s.goal, s.actions.join('; '), s.result, s.deps, s.risks, s.acc]));
  add('testy', 'Testy poprawności', ['Test', 'Oczekiwany wynik', 'Jak sprawdzić', 'Rodzaj'], D.plan.tests.map(t => [t.test, t.expected, t.how, t.kind]));
  return S;
}
const fname = (project, ext) => (project.name || 'projekt').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) + '_dokumentacja.' + ext;
const csvCell = (v) => { const s = v == null ? '' : String(v); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function toCsv(sec) { return '\ufeff' + [sec.headers, ...sec.rows].map(r => r.map(csvCell).join(';')).join('\r\n'); }
export function exportCsv(project, D, id) { const sec = buildDoc(project, D).find(s => s.id === id); download(fname(project, '').replace(/\.$/, '') + '_' + id + '.csv', toCsv(sec), 'text/csv;charset=utf-8'); }
export function exportXlsx(project, D) {
  const XLSX = window.XLSX; const wb = XLSX.utils.book_new();
  for (const s of buildDoc(project, D)) { const ws = XLSX.utils.aoa_to_sheet([...(s.note ? [[s.note], []] : []), s.headers, ...s.rows]); ws['!cols'] = s.headers.map((h, i) => ({ wch: Math.min(60, Math.max(10, h.length + 2, ...s.rows.slice(0, 200).map(r => String(r[i] ?? '').length))) })); XLSX.utils.book_append_sheet(wb, ws, s.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)); }
  const m = XLSX.utils.aoa_to_sheet([['Tabela', 'Kod M'], ...D.pq.queries.map(q => [q.target, q.m]), [], ['Parametr', 'Kod M'], ...D.pq.params.map(p => [p.name, p.m])]); m['!cols'] = [{ wch: 28 }, { wch: 120 }]; XLSX.utils.book_append_sheet(wb, m, 'Kod M');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
  download(fname(project, 'xlsx'), new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}
export function exportJson(project, D) {
  const doc = { aplikacja: 'Power BI Data Master', wersja: 1, eksport: new Date().toISOString(), projekt: { nazwa: project.name, demo: !!project.demo, pliki: project.files.map(f => ({ nazwa: f.name, grupa: f.source, rozmiar: f.size })) }, kpi: Object.assign({}, D.kpi), sekcje: Object.fromEntries(buildDoc(project, D).map(s => [s.id, s.rows.map(r => Object.fromEntries(s.headers.map((h, i) => [h, r[i]])))])), model: { schemat: D.model.schema, tabele: D.model.targets, relacje: D.model.relationships }, powerQuery: D.pq, dax: D.dax, decyzje: project.overrides.decisions };
  download(fname(project, 'json'), JSON.stringify(doc, null, 2), 'application/json');
}
const mdCell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
export function toMarkdown(project, D) {
  const S = buildDoc(project, D); let md = `# Dokumentacja modelu Power BI — ${project.name}\n\n${project.demo ? '> **DANE DEMONSTRACYJNE** — wyniki dotyczą syntetycznych danych testowych.\n\n' : ''}Wygenerowano: ${new Date().toLocaleString('pl-PL')} w aplikacji Power BI Data Master (analiza lokalna w przeglądarce).\n\nOznaczenia: *Fakt z danych* — policzone z plików; *Założenie* — przyjęte bez potwierdzenia; *Rekomendacja* — propozycja aplikacji.\n\n`;
  for (const s of S) { md += `## ${s.title}\n\n${s.note ? s.note + '\n\n' : ''}`; if (!s.rows.length) { md += '_Brak pozycji._\n\n'; continue; } md += `| ${s.headers.map(mdCell).join(' | ')} |\n| ${s.headers.map(() => '---').join(' | ')} |\n${s.rows.map(r => `| ${r.map(mdCell).join(' | ')} |`).join('\n')}\n\n`; }
  md += `## Kod Power Query (M)\n\n${D.pq.params.map(p => `### Parametr ${p.name}\n\n\`\`\`m\n${p.m}\n\`\`\`\n`).join('\n')}\n${D.pq.queries.map(q => `### ${q.target}\n\n\`\`\`m\n${q.m}\n\`\`\`\n`).join('\n')}\n## Miary DAX\n\n\`\`\`dax\n${D.dax.measures.map(m => `// ${m.business}\n${m.technical} =\n${m.dax}`).join('\n\n')}\n\`\`\`\n`;
  return md;
}
export function exportMarkdown(project, D) { download(fname(project, 'md'), toMarkdown(project, D), 'text/markdown;charset=utf-8'); }
const h = (v) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function toHtml(project, D, diagramSvg) {
  const S = buildDoc(project, D);
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dokumentacja — ${h(project.name)}</title><style>
  body{font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1c1c1e;max-width:1100px;margin:32px auto;padding:0 20px}h1{font-size:26px}h2{font-size:19px;margin-top:32px;border-bottom:1px solid #e5e5ea;padding-bottom:6px}
  table{border-collapse:collapse;width:100%;font-size:12px;margin:8px 0}th,td{border:1px solid #e5e5ea;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f2f2f7}pre{background:#f2f2f7;padding:12px;border-radius:8px;white-space:pre-wrap;font:12px/1.45 ui-monospace,Menlo,monospace}
  .demo{background:#fff4d6;border:1px solid #f2c811;padding:10px 14px;border-radius:8px}.toc{columns:2;font-size:13px}svg{max-width:100%;height:auto}@media print{h2{break-after:avoid}table,pre{break-inside:auto}tr{break-inside:avoid}body{margin:0}}
  </style></head><body><h1>Dokumentacja modelu Power BI — ${h(project.name)}</h1>${project.demo ? '<p class="demo"><strong>DANE DEMONSTRACYJNE</strong> — wyniki dotyczą syntetycznych danych testowych.</p>' : ''}
  <p>Wygenerowano ${h(new Date().toLocaleString('pl-PL'))} w aplikacji Power BI Data Master. Analiza wykonana lokalnie w przeglądarce. Oznaczenia: <em>fakt z danych</em>, <em>założenie</em>, <em>rekomendacja</em>.</p>
  <ol class="toc">${S.map(s => `<li><a href="#${s.id}">${h(s.title)}</a></li>`).join('')}<li><a href="#m">Kod Power Query</a></li><li><a href="#daxcode">Kod DAX</a></li></ol>
  ${diagramSvg ? `<h2>Diagram modelu</h2>${diagramSvg}` : ''}
  ${S.map(s => `<h2 id="${s.id}">${h(s.title)}</h2>${s.note ? `<p>${h(s.note)}</p>` : ''}${s.rows.length ? `<table><thead><tr>${s.headers.map(x => `<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${r.map(x => `<td>${h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p><em>Brak pozycji.</em></p>'}`).join('')}
  <h2 id="m">Kod Power Query (M)</h2>${D.pq.params.map(p => `<h3>Parametr ${h(p.name)}</h3><pre>${h(p.m)}</pre>`).join('')}${D.pq.queries.map(q => `<h3>${h(q.target)}</h3><pre>${h(q.m)}</pre>`).join('')}
  <h2 id="daxcode">Kod DAX</h2><pre>${h(D.dax.measures.map(m => `// ${m.business}\n${m.technical} =\n${m.dax}`).join('\n\n'))}</pre></body></html>`;
}
function diagramForExport() {
  const svg = document.querySelector('#dg'); if (!svg) return '';
  const c = svg.cloneNode(true); const css = getComputedStyle(document.documentElement);
  return c.outerHTML.replace(/var\(--([a-z0-9-]+)\)/g, (_, v) => css.getPropertyValue('--' + v).trim() || '#888');
}
export function exportHtml(project, D) { download(fname(project, 'html'), toHtml(project, D, diagramForExport()), 'text/html;charset=utf-8'); }
export function exportPdf(project, D) {
  const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; fr.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fr); fr.srcdoc = toHtml(project, D, diagramForExport());
  fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } finally { setTimeout(() => fr.remove(), 60000); } };
}
