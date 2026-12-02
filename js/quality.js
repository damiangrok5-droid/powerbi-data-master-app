// Ocena jakości danych: wskaźnik 0–100 dla kolumny i tabeli z uzasadnieniem.
export function columnQuality(c, concept) {
  let score = 100; const notes = [];
  const pen = (v, txt, sev = 'warn') => { if (v > 0) { score -= v; notes.push({ txt, sev, pts: Math.round(v) }); } };
  if (c.nonNull === 0) { pen(60, 'kolumna całkowicie pusta', 'bad'); return { score: Math.max(0, Math.round(score)), notes, issues: notes.length }; }
  const keyLike = concept && concept.role === 'klucz';
  pen(Math.min(40, c.nullPct * (keyLike ? 80 : 50)), `${(c.nullPct * 100).toFixed(1).replace('.', ',')}% pustych wartości`, c.nullPct > 0.2 ? 'bad' : 'warn');
  if (c.mismatches > 0) pen(Math.min(30, 5 + c.mismatches / Math.max(1, c.nonNull) * 100), `${c.mismatches} wartości niezgodnych z typem (np. „${c.mismatchExamples[0] ? c.mismatchExamples[0].example : ''}”)`, 'bad');
  if (c.excelErrors > 0) pen(Math.min(20, 5 + c.excelErrors), `${c.excelErrors} błędów Excela (#DIV/0!, #N/A…)`, 'bad');
  const df = Object.keys(c.dateFormats || {}); if (df.length > 1) pen(10, `daty w ${df.length} formatach: ${df.join(', ')}`);
  if (c.ambiguousDates > 0 && c.ambiguousDates === c.dateCount) pen(4, 'kolejność dzień/miesiąc niejednoznaczna — przyjęto ustawienie importu', 'warn');
  const ns = Object.keys(c.numStyles || {}).filter(s => s === 'comma' || s === 'dot'); if (ns.length > 1) pen(10, 'liczby z przecinkiem i z kropką dziesiętną jednocześnie');
  if (c.numStyles && (c.numStyles['waluta-tekst'] || c.numStyles['procent-tekst'])) pen(5, 'liczby zapisane z jednostką (zł, %) jako tekst');
  if (c.placeholders > 0) pen(Math.min(8, 2 + c.placeholders / Math.max(1, c.rows) * 50), `${c.placeholders} braków zapisanych tekstem (np. „N/A”, „-”, „brak”)`);
  if (c.spaces > 0) pen(Math.min(8, 2 + c.spaces / Math.max(1, c.nonNull) * 40), `${c.spaces} wartości ze spacjami na początku/końcu`);
  if (c.caseVariantGroups > 0) pen(Math.min(10, 3 + c.caseVariantGroups), `${c.caseVariantGroups} grup wartości różniących się wielkością liter/spacjami (np. ${c.caseExamples[0] ? c.caseExamples[0].map(x => '„' + x + '”').join(' / ') : ''})`);
  if (c.distinct === 1 && c.rows > 1) pen(15, 'wartość stała — brak wartości analitycznej');
  if (keyLike && c.dupKeyCount > 0 && c.uniquePct > 0.9) pen(10, `klucz z duplikatami (${c.dupKeyCount} powtarzających się wartości, np. „${c.dupKeyExamples[0] ? c.dupKeyExamples[0].value : ''}” × ${c.dupKeyExamples[0] ? c.dupKeyExamples[0].count : ''})`, 'bad');
  if (c.textNum > 0 && c.textNum < c.numCount && (c.typeCounts.int + c.typeCounts.dec) > 0 && c.textNum !== c.numCount) pen(3, 'część liczb zapisana jako tekst', 'warn');
  score = Math.max(0, Math.round(score));
  if (!notes.length) notes.push({ txt: 'brak wykrytych problemów', sev: 'ok', pts: 0 });
  return { score, notes, issues: notes.filter(n => n.sev !== 'ok').length };
}
export function tableQuality(t, colQ, sem) {
  const scores = colQ.map(q => q.score);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  let score = avg; const notes = [];
  notes.push({ txt: `średnia jakość ${scores.length} kolumn: ${Math.round(avg)}`, sev: 'info' });
  if (t.duplicates.duplicateRows > 0) { const p = Math.min(20, 5 + t.duplicates.duplicateRows / Math.max(1, t.rowCount) * 100); score -= p; notes.push({ txt: `${t.duplicates.duplicateRows} zduplikowanych wierszy (np. wiersz ${t.duplicates.example.dupRow} = wiersz ${t.duplicates.example.firstRow})`, sev: 'bad', pts: Math.round(p) }); }
  if (!t.grain.combos.length) { score -= 10; notes.push({ txt: 'nie znaleziono unikalnej kombinacji do 3 kolumn — poziom szczegółowości niejednoznaczny', sev: 'bad', pts: 10 }); }
  if (t.emptyRowsRemoved > 0) notes.push({ txt: `${t.emptyRowsRemoved} pustych wierszy pominięto przy imporcie`, sev: 'info' });
  const empties = t.columns.filter(c => c.nonNull === 0).length; if (empties) notes.push({ txt: `${empties} pustych kolumn`, sev: 'warn' });
  if (sem && sem.wide.columns.length) { score -= 5; notes.push({ txt: `układ szeroki (${sem.wide.columns.length} kolumn ${sem.wide.kind}) — wymaga unpivot`, sev: 'warn', pts: 5 }); }
  return { score: Math.max(0, Math.round(score)), notes, issues: colQ.reduce((a, q) => a + q.issues, 0) + (t.duplicates.duplicateRows > 0 ? 1 : 0) + (!t.grain.combos.length ? 1 : 0) };
}
export function qualityLabel(s) { return s >= 85 ? 'dobra' : s >= 65 ? 'do poprawy' : 'słaba'; }
export function qualityClass(s) { return s >= 85 ? 'ok' : s >= 65 ? 'warn' : 'bad'; }
