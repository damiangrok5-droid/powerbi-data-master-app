// Poziom szczegółowości (grain) tabel i ryzyka łączenia tabel o różnych poziomach agregacji.
import { ENTITIES, MONTH_INDEX } from './semantics.js';
function colLabel(t, sem, name) {
  const i = t.columns.findIndex(c => c.name === name); const c = t.columns[i]; const k = sem.concepts[i];
  if (k.role === 'data') return c.monthStartShare >= 0.95 || (c.dateFormats && c.dateFormats['RRRR-MM']) ? 'miesiąc (' + name + ')' : 'dzień (' + name + ')';
  if (k.role === 'okres') return (k.attr === 'rok' ? 'rok' : k.attr === 'kwartal' ? 'kwartał' : 'okres') + ' (' + name + ')';
  if (k.entity) return ENTITIES[k.entity].label.toLowerCase() + ' (' + name + ')';
  return name;
}
export function describeGrain(t, sem, override) {
  const g = t.grain;
  let combo = null;
  if (g.combos.length) {
    const scored = g.combos.map(cb => ({ cb, s: cb.length * 10 - cb.filter(n => { const i = t.columns.findIndex(c => c.name === n); return ['klucz', 'data', 'okres'].includes(sem.concepts[i].role); }).length * 3 }));
    scored.sort((a, b) => a.s - b.s); combo = scored[0].cb;
  }
  let text, conf;
  if (combo) {
    const roles = combo.map(n => sem.concepts[t.columns.findIndex(c => c.name === n)]);
    if (combo.length === 1 && roles[0].entity === 'dokument') text = `jedna transakcja / dokument (${combo[0]})`;
    else if (combo.length === 1 && roles[0].entity === 'wizyta') text = `jedna wizyta (${combo[0]})`;
    else if (combo.length === 2 && roles.some(r => r.entity === 'dokument')) text = `jedna pozycja dokumentu (${combo.join(' + ')})`;
    else if (combo.length === 1 && roles[0].role === 'data') text = `jeden rekord na dzień (${combo[0]})`;
    else text = 'jeden rekord na ' + combo.map(n => colLabel(t, sem, n)).join(' i ');
    const keyish = roles.filter(r => ['klucz', 'data', 'okres'].includes(r.role)).length / roles.length;
    conf = 0.55 + 0.35 * keyish; if (g.sampled) conf -= 0.1;
  } else {
    text = 'nie ustalono — żadna kombinacja do 3 kolumn nie jest unikalna'; conf = 0.3;
  }
  let after = null;
  if (sem.wide.columns.length) {
    const rest = t.columns.filter(c => !sem.wide.columns.includes(c.name) && sem.concepts[t.columns.indexOf(c)].role !== 'miara').map(c => colLabel(t, sem, c.name));
    after = 'po unpivot: jeden rekord na ' + rest.concat([sem.wide.kind === 'lata' ? 'rok' : 'miesiąc']).join(' i ');
    text = 'układ szeroki — jeden wiersz na ' + (rest.join(' i ') || 'pozycję') + ', okresy w kolumnach';
  }
  const timeLevel = (() => {
    if (sem.wide.columns.length) return sem.wide.kind === 'lata' ? 'rok' : 'miesiąc';
    const dc = t.columns.filter((c, i) => sem.concepts[i].role === 'data');
    if (dc.length) return dc.some(c => c.monthStartShare < 0.95 && !(c.dateFormats && c.dateFormats['RRRR-MM'])) ? 'dzień' : 'miesiąc';
    if (sem.concepts.some(k => k.attr === 'miesiac')) return 'miesiąc';
    if (sem.concepts.some(k => k.attr === 'rok')) return 'rok';
    return null;
  })();
  const entities = [...new Set(sem.concepts.filter(k => k.entity && ['klucz', 'atrybut'].includes(k.role)).map(k => k.entity))];
  return { text: override ? override : text, auto: text, after, combo, conf: override ? 1 : conf, confirmed: !!override, timeLevel, entities, sampled: g.sampled, bestNonUnique: g.bestNonUnique };
}

export function grainRisks(model, tables, sem, relations, grains) {
  const risks = []; const tById = new Map(tables.map(t => [t.id, t]));
  const facts = model.targets.filter(x => x.kind === 'fakt');
  // 1. relacje wiele-do-wielu, duplikaty kluczy, sieroty
  for (const r of relations) for (const rk of r.risks) {
    const map = { 'wiele-do-wielu': ['relacje wiele-do-wielu', 'wysokie'], 'duplikaty klucza': ['zwielokrotnienie rekordów / podwójne naliczanie', 'wysokie'], 'brak w wymiarze': ['niepoprawne filtrowanie (brak klucza w wymiarze)', 'średnie'], 'normalizacja': ['niespójny format klucza', 'niskie'] };
    const [cat, sev] = map[rk.kind] || [rk.kind, 'średnie'];
    risks.push({ category: cat, severity: sev, tables: [tById.get(r.oneTable).fileName, tById.get(r.manyTable).fileName], example: rk.text, fix: rk.fix, source: 'relacja ' + r.oneCol + ' ↔ ' + r.manyCol });
  }
  // 2. pełne duplikaty wierszy w faktach
  for (const t of tables) if (t.duplicates.duplicateRows > 0) {
    risks.push({ category: 'podwójne naliczanie (duplikaty wierszy)', severity: 'wysokie', tables: [t.fileName], example: `${t.duplicates.duplicateRows} wierszy jest identycznych z wcześniejszymi (np. wiersz ${t.duplicates.example.dupRow} powtarza wiersz ${t.duplicates.example.firstRow}: ${t.duplicates.example.values.slice(0, 5).map(v => v == null ? '∅' : v).join(' | ')}). Sumy miar będą zawyżone.`, fix: 'Ustal z właścicielem danych, czy to rzeczywiste powtórzenia (np. dwie identyczne sprzedaże), czy błąd eksportu. Jeżeli błąd — Table.Distinct w Power Query.' });
  }
  // 3. konflikt poziomów agregacji między faktami
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) {
    const A = facts[i], B = facts[j]; const ta = tById.get(A.sourceId), tb = tById.get(B.sourceId); if (!ta || !tb) continue;
    const ga = grains[ta.id], gb = grains[tb.id];
    const shared = ga.entities.filter(e => gb.entities.includes(e));
    const diffTime = ga.timeLevel && gb.timeLevel && ga.timeLevel !== gb.timeLevel;
    const onlyA = ga.entities.filter(e => !gb.entities.includes(e)), onlyB = gb.entities.filter(e => !ga.entities.includes(e));
    if (!shared.length && !diffTime) continue;
    if (!diffTime && !onlyA.length && !onlyB.length) continue;
    const pair = relations.find(r => (r.oneTable === ta.id && r.manyTable === tb.id) || (r.oneTable === tb.id && r.manyTable === ta.id));
    const ex = pair && pair.pair.fan ? ` Przykład z danych: „${pair.pair.fan.value}” ma ${pair.pair.fan.countA} wierszy po jednej stronie i ${pair.pair.fan.countB} po drugiej — bezpośredni merge da ${pair.pair.fan.product} wierszy i powieli wartości.` : '';
    risks.push({
      category: 'konflikt poziomów agregacji', severity: 'wysokie', tables: [ta.fileName, tb.fileName],
      example: `${A.name}: ${ga.text}${ga.timeLevel ? ' (czas: ' + ga.timeLevel + ')' : ''}. ${B.name}: ${gb.after || gb.text}${gb.timeLevel ? ' (czas: ' + gb.timeLevel + ')' : ''}.` + (onlyA.length || onlyB.length ? ` Wymiary tylko w jednej tabeli: ${onlyA.concat(onlyB).map(e => ENTITIES[e].label).join(', ')}.` : '') + ex,
      fix: `Nie scalaj tych tabel (merge) ani nie łącz ich relacją. Zostaw dwa osobne fakty połączone wspólnymi wymiarami${shared.length ? ' (' + shared.map(e => ENTITIES[e].label).join(', ') + ')' : ''}${diffTime ? ' i kalendarzem na poziomie ' + [ga.timeLevel, gb.timeLevel].sort().reverse()[0] : ''}. Porównania (np. plan vs wykonanie) licz miarami na wspólnym poziomie.`
    });
    if (onlyA.length || onlyB.length) risks.push({ category: 'niepoprawne filtrowanie', severity: 'średnie', tables: [ta.fileName, tb.fileName], example: `Filtr wymiaru ${onlyA.concat(onlyB).map(e => ENTITIES[e].label).join(', ')} nie zadziała na tabeli, która go nie zawiera — miara pokaże wartość całkowitą dla każdego elementu.`, fix: 'W miarach porównawczych użyj ISCROSSFILTERED/ISINSCOPE do ukrycia wartości na nieobsługiwanym poziomie albo przygotuj alokację (np. podział planu na produkty wg udziału).' });
    if (diffTime) risks.push({ category: 'utrata szczegółowości', severity: 'średnie', tables: [ta.fileName, tb.fileName], example: `Sprowadzenie obu tabel do jednej tabeli wymagałoby agregacji danych dziennych do poziomu ${[ga.timeLevel, gb.timeLevel].includes('miesiąc') ? 'miesiąca' : 'roku'} — tracimy analizę dzienną.`, fix: 'Zachowaj fakt szczegółowy w oryginalnym grain; tabelę agregacyjną dodaj tylko dla wydajności.' });
  }
  // 4. tabele faktów bez unikalnego grain
  for (const t of tables) { const g = grains[t.id]; if (!g.combo && !sem[t.id].wide.columns.length && g.bestNonUnique && g.bestNonUnique.example) risks.push({ category: 'niejednoznaczny grain', severity: 'średnie', tables: [t.fileName], example: `Kombinacja ${g.bestNonUnique.columns.join(' + ')} powtarza się ${g.bestNonUnique.duplicateKeys} razy (np. ${g.bestNonUnique.example.key.join(' | ')} × ${g.bestNonUnique.example.count}).`, fix: 'Potwierdź, co oznacza jeden wiersz. Jeżeli to agregaty — dodaj brakującą kolumnę rozróżniającą lub zagreguj dane do jawnego poziomu.' }); }
  // 5. relacje dwukierunkowe / wiele-do-wielu ustawione ręcznie
  for (const r of model.relationships) {
    if (r.direction === 'both') risks.push({ category: 'dwukierunkowe filtrowanie', severity: 'średnie', tables: [r.from.table, r.to.table], example: `Relacja ${r.from.table}[${r.from.column}] → ${r.to.table}[${r.to.column}] filtruje w obu kierunkach.`, fix: 'Ustaw filtrowanie jednokierunkowe; tam gdzie potrzebne, użyj CROSSFILTER w konkretnej mierze.' });
    if (r.cardinality === '*:*') risks.push({ category: 'relacje wiele-do-wielu', severity: 'wysokie', tables: [r.from.table, r.to.table], example: `Relacja ${r.from.table}[${r.from.column}] ↔ ${r.to.table}[${r.to.column}] ma kardynalność wiele-do-wielu.`, fix: 'Zastąp wspólnym wymiarem lub tabelą pomostową.' });
  }
  return risks;
}
