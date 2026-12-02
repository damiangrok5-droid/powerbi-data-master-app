// Projekt modelu danych: tabele docelowe (fakty, wymiary, słowniki, pomosty, mapujące, techniczne), relacje i kalendarz.
import { ENTITIES } from './semantics.js';
import { suggestType } from './mapping.js';
import { pascal, fmtInt } from './util.js';

const SUBTYPE_NAME = { 'sprzedaż': 'Sprzedaż', transakcje: 'Transakcje', 'budżet': 'Budżet', plan: 'Plan', prognoza: 'Prognoza', cele: 'Cele', wizyty: 'Wizyty', koszty: 'Koszty' };
const PURPOSE = {
  fakt: (st) => `Zdarzenia / wartości liczbowe (${st}) do agregacji w miarach`,
  wymiar: (st) => `Opis i filtrowanie: ${st}`, slownik: () => 'Słownik kod → opis', kalendarz: () => 'Wspólna oś czasu dla wszystkich faktów (Time Intelligence)',
  pomost: () => 'Rozwiązanie relacji wiele-do-wielu', mapujaca: () => 'Mapowanie identyfikatorów między systemami', techniczna: () => 'Tabela techniczna'
};

export function buildModel(ctx) {
  const { tables, sem, relations, stdMap, grains, overrides, decisions } = ctx;
  const role = (t) => overrides.tableRole[t.id] || sem[t.id].role;
  const used = new Set();
  const uniq = (n) => { let x = n, i = 2; while (used.has(x)) x = n + ' ' + (i++); used.add(x); return x; };
  const targets = []; const bySource = new Map();
  const refreshFact = decisions.refresh || null;
  const excluded = (t, c) => (overrides.excludedColumns[t.id] || []).includes(c.name);
  const sigMap = new Map();
  const fileBase = (t) => { const b = t.fileName.replace(/\.[^.]+$/, '').replace(/[_\-.\s]*(19|20)\d{2}([_\-.]?\d{1,2})?/g, ' ').replace(/[_\-.]+/g, ' ').trim() || t.fileName; return b.charAt(0).toUpperCase() + b.slice(1); };
  const factSub = {}; { const seen = new Set(); for (const t of tables) { if (role(t) !== 'fakt') continue; const sg = t.headers.map(h => String(h).trim().toLowerCase()).sort().join('|'); if (seen.has(sg)) continue; seen.add(sg); const st = overrides.tableSubtype[t.id] || sem[t.id].subtype; factSub[st] = (factSub[st] || 0) + 1; } }
  for (const t of tables) {
    const s = sem[t.id]; const r = role(t);
    const sig = r + '#' + t.headers.map(h => String(h).trim().toLowerCase()).sort().join('|');
    if (sigMap.has(sig) && t.headers.length > 1) { const ex = sigMap.get(sig); ex.sources.push(t.fileName + (t.multiSheet ? ' / ' + t.sheet : '')); ex.appendIds.push(t.id); ex.rows += t.rowCount; ex.sizeEstimate += t.rowCount * t.colCount * 10 / 1048576; bySource.set(t.id, ex); continue; }
    let name;
    if (r === 'fakt') { const st = overrides.tableSubtype[t.id] || s.subtype; name = 'Fakt ' + (SUBTYPE_NAME[st] && st !== 'transakcje' && factSub[st] === 1 ? SUBTYPE_NAME[st] : fileBase(t)); }
    else if (r === 'wymiar') name = 'Dim ' + (s.entity ? ENTITIES[s.entity].label : pascal(t.fileName.replace(/\.[^.]+$/, '')));
    else if (r === 'kalendarz') name = 'Dim Kalendarz';
    else if (r === 'slownik') name = 'Słownik ' + pascal(t.fileName.replace(/\.[^.]+$/, ''));
    else if (r === 'pomost') name = 'Pomost ' + pascal(t.fileName.replace(/\.[^.]+$/, ''));
    else name = 'Map ' + pascal(t.fileName.replace(/\.[^.]+$/, ''));
    if (t.multiSheet && r !== 'kalendarz') name += ' ' + pascal(t.sheet);
    name = uniq(name);
    const cols = t.columns.map((c, i) => {
      const k = s.concepts[i]; const target = stdMap.get(t.id + '|' + c.name) || c.name; const type = suggestType(c, k);
      const drop = c.nonNull === 0 || (c.distinct === 1 && t.rowCount > 1 && k.role !== 'klucz') || excluded(t, c) || (s.wide.columns.includes(c.name));
      return { source: c.name, name: target, type, role: k.role, pii: c.pii, drop, dropReason: c.nonNull === 0 ? 'pusta' : excluded(t, c) ? 'wykluczona decyzją (dane osobowe / zbędna)' : s.wide.columns.includes(c.name) ? 'unpivot' : (c.distinct === 1 && k.role !== 'klucz') ? 'stała wartość' : null };
    });
    if (s.wide.columns.length) { cols.push({ source: null, name: 'Okres', type: 'text', role: 'okres', calc: 'unpivot: nazwa kolumny' }); cols.push({ source: null, name: 'DataMiesiaca', type: 'date', role: 'data', calc: 'data 1. dnia miesiąca z kolumny Okres' + (s.concepts.some(k => k.attr === 'rok') ? ' i roku' : ' (rok: do potwierdzenia)') }); cols.push({ source: null, name: 'Wartosc', type: 'fixed', role: 'miara', calc: 'unpivot: wartość' }); }
    const pk = r === 'fakt' ? null : (s.pkCol ? stdMap.get(t.id + '|' + s.pkCol) || s.pkCol : (grains[t.id].combo ? grains[t.id].combo.map(n => stdMap.get(t.id + '|' + n) || n).join(' + ') : null));
    const tgt = {
      name, kind: r, sourceId: t.id, sources: [t.fileName + (t.multiSheet ? ' / ' + t.sheet : '')], subtype: overrides.tableSubtype[t.id] || s.subtype,
      purpose: PURPOSE[r] ? PURPOSE[r](overrides.tableSubtype[t.id] || s.subtype) : '', grain: grains[t.id], pk, pkSource: s.pkCol, fks: [], columns: cols,
      calculated: [], dedup: '', history: '', refresh: '', rows: t.rowCount, sizeEstimate: null, derived: false, confidence: overrides.tableRole[t.id] ? 1 : s.roleConfidence
    };
    if (r === 'fakt') {
      tgt.dedup = t.duplicates.duplicateRows ? `Wykryto ${fmtInt(t.duplicates.duplicateRows)} pełnych duplikatów — usuń (Table.Distinct) po potwierdzeniu, że to błąd eksportu` : 'Brak pełnych duplikatów; kontrola unikalności grain przy każdym odświeżeniu';
      tgt.history = 'Fakty dopisywane (append); przy danych zmienianych wstecz — odświeżanie przyrostowe z oknem korekt';
      const ic = cols.find(c => c.role === 'miara' && /ilosc|qty|quantity/i.test(c.name)), pc = cols.find(c => c.role === 'miara' && /cena|price/i.test(c.name)), vc = cols.find(c => c.role === 'miara' && /wartosc|amount|value|kwota/i.test(c.name));
      if (ic && pc && !vc) tgt.calculated.push({ name: 'Wartosc', expr: `[${ic.name}] * [${pc.name}]`, where: 'Power Query (kolumna niestandardowa)', why: 'brak kolumny wartości — wyliczenie z ilości i ceny' });
      if (s.wide.columns.length) tgt.calculated.push({ name: 'DataMiesiaca', expr: '#date(Rok, NumerMiesiaca(Okres), 1)', where: 'Power Query', why: 'klucz do kalendarza po unpivot' });
    } else if (r === 'wymiar' || r === 'slownik') {
      const pc = t.columns.find(c => c.name === s.pkCol);
      tgt.dedup = pc && pc.dupKeyCount ? `Klucz ${s.pkCol} ma ${pc.dupKeyCount} powtórzeń (np. „${pc.dupKeyExamples[0].value}” × ${pc.dupKeyExamples[0].count}) — deduplikacja po kluczu: zachowaj rekord najnowszy (jeśli jest data modyfikacji) lub pierwszy` : 'Klucz unikalny — Table.Distinct po kluczu jako zabezpieczenie';
      const scd2 = t.columns.some(c => /valid|od_dnia|do_dnia|effective|obowiaz|wazn/i.test(c.name));
      tgt.history = scd2 ? 'SCD typ 2 (kolumny ważności od/do wykryte) — klucz techniczny wersji' : 'SCD typ 1 (nadpisanie) — do potwierdzenia, czy potrzebna historia zmian atrybutów';
    }
    tgt.refresh = r === 'fakt' ? (refreshFact || 'codziennie (założenie)') : (refreshFact ? refreshFact : 'codziennie lub tygodniowo (założenie)');
    const keptCols = cols.filter(c => !c.drop).length;
    tgt.sizeEstimate = Math.max(0.01, t.rowCount * keptCols * 10 / 1048576);
    tgt.appendIds = [t.id];
    targets.push(tgt); bySource.set(t.id, tgt); sigMap.set(sig, tgt);
  }
  // --- relacje automatyczne
  const auto = [];
  const seenPair = new Set();
  for (const rel of relations) {
    if (rel.card === '*:*') continue;
    const one = bySource.get(rel.oneTable), many = bySource.get(rel.manyTable); if (!one || !many || one === many) continue;
    const key = one.name + '>' + many.name; if (seenPair.has(key) || seenPair.has(many.name + '>' + one.name)) continue;
    if (one.kind === 'fakt' && many.kind !== 'fakt') continue; // fakt nie filtruje wymiaru
    seenPair.add(key);
    const fromCol = stdMap.get(rel.oneTable + '|' + rel.oneCol) || rel.oneCol, toCol = stdMap.get(rel.manyTable + '|' + rel.manyCol) || rel.manyCol;
    const risk = rel.risks.map(r => r.kind).join(', ') + (one.kind === 'fakt' ? (rel.risks.length ? ', ' : '') + 'relacja fakt–fakt (nagłówek–pozycje): rozważ scalenie nagłówka do pozycji' : '');
    auto.push({ id: 'r_' + auto.length, from: { table: one.name, column: fromCol }, to: { table: many.name, column: toCol }, cardinality: rel.card === '1:1' ? '1:1' : '1:*', direction: 'single', active: true, confidence: rel.confidence, reason: `${Math.round(rel.containment * 100)}% wartości ${rel.manyCol} występuje w ${rel.oneCol} (unikalny${rel.dupInKey ? ' po deduplikacji' : ''})`, risk, origin: 'dane', order: one.kind === 'kalendarz' ? 0 : one.derived ? 2 : 1 });
  }
  // --- wymiary wywiedzione ze wspólnych atrybutów (relacje *:*)
  const groups = []; const nodeGroup = new Map();
  for (const rel of relations) {
    if (rel.card !== '*:*' || rel.containment < 0.5) continue;
    const a = rel.oneTable + '|' + rel.oneCol, b = rel.manyTable + '|' + rel.manyCol;
    const ta = bySource.get(rel.oneTable), tb = bySource.get(rel.manyTable); if (!ta || !tb || ta === tb) continue;
    if (ta.kind !== 'fakt' && tb.kind !== 'fakt') continue;
    let g = nodeGroup.get(a) || nodeGroup.get(b);
    if (!g) { g = { nodes: new Set(), rels: [] }; groups.push(g); }
    g.nodes.add(a); g.nodes.add(b); g.rels.push(rel); nodeGroup.set(a, g); nodeGroup.set(b, g);
  }
  for (const g of groups) {
    const nodes = [...g.nodes].map(n => { const i = n.indexOf('|'); return { tid: n.slice(0, i), col: n.slice(i + 1) }; });
    const tIds = new Set(nodes.map(n => bySource.get(n.tid).name)); if (tIds.size < 2) continue;
    const stdNames = nodes.map(n => stdMap.get(n.tid + '|' + n.col) || n.col);
    const std = stdNames.sort((a, b) => stdNames.filter(x => x === b).length - stdNames.filter(x => x === a).length)[0];
    // pomiń jeśli istnieje już wymiar z tym kluczem
    if (targets.some(x => x.kind === 'wymiar' && x.pk === std)) continue;
    const dn = uniq('Dim ' + std.replace(/ID$/, ''));
    const distinctMax = Math.max(...nodes.map(n => { const t = tables.find(x => x.id === n.tid); const c = t.columns.find(cc => cc.name === n.col); return c.distinct; }));
    const ex = g.rels[0].pair.fan;
    const tgt = { name: dn, kind: 'wymiar', derived: true, sourceId: null, sources: nodes.map(n => { const t = tables.find(x => x.id === n.tid); return t.fileName + '[' + n.col + ']'; }), subtype: 'wymiar wspólny',
      purpose: `Wspólny wymiar (conformed) z unikalnych wartości ${std} — rozwiązuje relację wiele-do-wielu między tabelami`, grain: { text: 'jeden rekord na ' + std, conf: 0.8, timeLevel: null, entities: [] }, pk: std, fks: [],
      columns: [{ source: null, name: std, type: 'text', role: 'klucz', calc: 'Table.Distinct z połączenia (append) kolumn źródłowych' }], calculated: [], dedup: 'Table.Distinct po kluczu po Text.Trim/Text.Upper', history: 'SCD typ 1', refresh: 'razem z faktami', rows: distinctMax, rowsIsEstimate: true, sizeEstimate: 0.01,
      confidence: 0.75, note: ex ? `Przykład: wartość „${ex.value}” występuje ${ex.countA}× i ${ex.countB}× w łączonych tabelach — bezpośrednia relacja byłaby wiele-do-wielu.` : '' };
    targets.push(tgt);
    const linkedT = new Set();
    for (const n of nodes) { const t = bySource.get(n.tid); if (linkedT.has(t.name)) continue; linkedT.add(t.name); auto.push({ id: 'r_' + auto.length, from: { table: dn, column: std }, to: { table: t.name, column: stdMap.get(n.tid + '|' + n.col) || n.col }, cardinality: '1:*', direction: 'single', active: true, confidence: 0.75, reason: 'wspólny atrybut bez unikalnej tabeli wymiaru — wymiar wywiedziony', risk: '', origin: 'wywiedziona', order: 2 }); }
  }
  // --- tabele mapujące: ta sama encja, klucze w różnych tabelach bez dopasowania wartości
  const keyByEntity = new Map();
  for (const t of tables) sem[t.id].concepts.forEach((k, i) => { if (k.role === 'klucz' && k.entity && k.entity !== 'dokument' && k.entity !== 'wizyta') { if (!keyByEntity.has(k.entity)) keyByEntity.set(k.entity, []); keyByEntity.get(k.entity).push({ t, c: t.columns[i] }); } });
  for (const [ent, list] of keyByEntity) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j]; if (A.t.id === B.t.id) continue;
      const linked = relations.some(r => (r.oneTable === A.t.id && r.manyTable === B.t.id) || (r.oneTable === B.t.id && r.manyTable === A.t.id));
      if (!linked && !targets.some(x => x.kind === 'mapujaca' && x.entity === ent)) {
        const dn = uniq('Map ' + ENTITIES[ent].label);
        targets.push({ name: dn, kind: 'mapujaca', derived: true, entity: ent, sourceId: null, sources: [A.t.fileName + '[' + A.c.name + ']', B.t.fileName + '[' + B.c.name + ']'], subtype: 'mapowanie identyfikatorów', purpose: `Wartości ${A.c.name} i ${B.c.name} oznaczają tę samą encję (${ENTITIES[ent].label}), ale się nie pokrywają — potrzebna tabela przejść między systemami`, grain: { text: `jeden rekord na parę identyfikatorów`, conf: 0.5, entities: [] }, pk: A.c.name + ' + ' + B.c.name, fks: [], columns: [{ name: A.c.name, type: 'text', role: 'klucz' }, { name: B.c.name, type: 'text', role: 'klucz' }], calculated: [], dedup: 'unikalność pary', history: 'wersjonowanie zmian mapowania (data od/do)', refresh: 'przy zmianach w systemach', rows: null, sizeEstimate: 0.01, confidence: 0.5, needsData: true, note: 'Wymaga dostarczenia przez właściciela danych lub ręcznego przygotowania.' });
      }
    }
  }
  // --- kalendarz
  const userCal = targets.find(x => x.kind === 'kalendarz');
  const dateRefs = [];
  for (const tgt of targets.filter(x => x.kind === 'fakt')) {
    const t = tables.find(x => x.id === tgt.sourceId); const s = sem[t.id];
    if (!t) continue;
    const dcs = t.columns.filter((c, i) => s.concepts[i].role === 'data' && c.nonNull > 0);
    if (s.wide.columns.length) dateRefs.push({ tgt, col: 'DataMiesiaca', min: null, max: null, monthly: true });
    dcs.sort((a, b) => (/(sprzed|sale|transak|dokument|doc|order|zamow|wizyt|visit|data$|^data|^date)/i.test(b.name) ? 1 : 0) - (/(sprzed|sale|transak|dokument|doc|order|zamow|wizyt|visit|data$|^data|^date)/i.test(a.name) ? 1 : 0) || a.nullCount - b.nullCount);
    dcs.forEach((c, k) => dateRefs.push({ tgt, col: stdMap.get(t.id + '|' + c.name) || c.name, min: c.dateMin, max: c.dateMax, monthly: c.monthStartShare >= 0.95, first: k === 0, timePart: c.timePart }));
  }
  if (dateRefs.length) {
    let cal = userCal;
    const mins = dateRefs.map(d => d.min).filter(Boolean).sort(), maxs = dateRefs.map(d => d.max).filter(Boolean).sort();
    const y1 = mins.length ? +mins[0].slice(0, 4) : null, y2 = maxs.length ? +maxs[maxs.length - 1].slice(0, 4) : null;
    if (!cal) {
      cal = { name: uniq('Dim Kalendarz'), kind: 'kalendarz', derived: true, sourceId: null, sources: ['generowana w Power Query / DAX'], subtype: 'kalendarz', purpose: PURPOSE.kalendarz(), grain: { text: 'jeden rekord na dzień', conf: 1, entities: [] }, pk: 'Data', fks: [],
        columns: [{ name: 'Data', type: 'date', role: 'klucz' }, { name: 'Rok', type: 'int' }, { name: 'Kwartal', type: 'text' }, { name: 'MiesiacNr', type: 'int' }, { name: 'Miesiac', type: 'text' }, { name: 'RokMiesiac', type: 'text' }, { name: 'DataMiesiaca', type: 'date' }, { name: 'TydzienISO', type: 'int' }, { name: 'DzienTygodnia', type: 'text' }, { name: 'CzyDzienRoboczy', type: 'bool' }],
        calculated: [{ name: 'Rok, Kwartal, Miesiac, RokMiesiac', expr: 'Date.Year / Date.QuarterOfYear / Date.MonthName(…, "pl-PL")', where: 'Power Query', why: 'kolumny kalendarza liczone raz przy odświeżeniu' }],
        dedup: 'n/d (generowana)', history: 'n/d', refresh: 'przy każdym odświeżeniu (zakres dynamiczny)', rows: y1 && y2 ? (y2 - y1 + 1) * 365 + Math.floor((y2 - y1 + 1) / 4) : null, rowsIsEstimate: true, sizeEstimate: 0.05, confidence: 0.95, range: y1 && y2 ? `${y1}-01-01 – ${y2}-12-31` : 'zakres do ustalenia' };
      targets.push(cal);
    }
    const seenFact = new Set();
    for (const d of dateRefs) {
      const active = !seenFact.has(d.tgt.name); seenFact.add(d.tgt.name);
      auto.push({ id: 'r_' + auto.length, from: { table: cal.name, column: d.monthly ? 'Data' : 'Data' }, to: { table: d.tgt.name, column: d.col }, cardinality: '1:*', direction: 'single', active, confidence: 0.95, reason: (d.monthly ? 'dane miesięczne — klucz: 1. dzień miesiąca' : 'data zdarzenia') + (active ? '' : '; druga data w tej samej tabeli — relacja nieaktywna, używaj USERELATIONSHIP'), risk: d.timePart ? 'kolumna zawiera godzinę — przytnij do daty, inaczej relacja nie dopasuje wierszy' : '', origin: 'kalendarz', order: 0 });
    }
  }
  // techniczna tabela miar
  if (targets.some(x => x.kind === 'fakt')) targets.push({ name: '_Miary', kind: 'techniczna', derived: true, sourceId: null, sources: ['pusta tabela'], purpose: 'Kontener na miary DAX (porządek w modelu)', grain: { text: 'n/d', conf: 1, entities: [] }, pk: null, fks: [], columns: [], calculated: [], dedup: 'n/d', history: 'n/d', refresh: 'n/d', rows: 0, sizeEstimate: 0, confidence: 0.9 });
  for (const tgt of targets.filter(x => x.kind === 'fakt' && x.rows > 1000000)) targets.push({ name: uniq('Agg ' + tgt.name.replace(/^Fakt /, '') + ' Miesięcznie'), kind: 'agregacyjna', derived: true, sourceId: null, sources: [tgt.name], purpose: 'Agregacja miesięczna dla szybkich zapytań (Manage aggregations)', grain: { text: 'jeden rekord na miesiąc i klucze wymiarów', conf: 0.7, entities: [] }, pk: null, fks: [], columns: [], calculated: [], dedup: 'n/d', history: 'jak fakt', refresh: 'jak fakt', rows: null, sizeEstimate: null, confidence: 0.6 });

  // --- relacje: użytkownika lub automatyczne + rozwiązywanie niejednoznacznych ścieżek
  auto.sort((a, b) => a.order - b.order || b.confidence - a.confidence);
  const edges = new Map(); // from -> Set(to) (aktywne, jednokierunkowe)
  const countPaths = (x, y, memo = new Map()) => { if (x === y) return 1; if (memo.has(x)) return memo.get(x); let n = 0; for (const z of edges.get(x) || []) { n += countPaths(z, y, memo); if (n > 1) break; } memo.set(x, n); return n; };
  const ancestors = (x) => { const out = new Set([x]); let changed = true; while (changed) { changed = false; for (const [f, ts] of edges) if (!out.has(f) && [...ts].some(t => out.has(t))) { out.add(f); changed = true; } } return out; };
  for (const r of auto) {
    if (!r.active) continue;
    const a = r.from.table, b = r.to.table;
    if (!edges.has(a)) edges.set(a, new Set());
    edges.get(a).add(b);
    const amb = [...ancestors(a)].some(x => countPaths(x, b) > 1) || [...ancestors(a)].some(x => [...edges.keys()].some(() => false));
    // druga ścieżka do dowolnego potomka b
    let amb2 = false; const desc = [b]; const seen = new Set();
    while (desc.length && !amb2) { const d = desc.pop(); if (seen.has(d)) continue; seen.add(d); for (const x of ancestors(a)) if (countPaths(x, d) > 1) { amb2 = true; break; } for (const z of edges.get(d) || []) desc.push(z); }
    if (amb || amb2) { edges.get(a).delete(b); r.active = false; r.risk = (r.risk ? r.risk + '; ' : '') + 'niejednoznaczna ścieżka filtrowania — relacja ustawiona jako nieaktywna (aktywuj w mierze przez USERELATIONSHIP lub usuń kolumnę z jednej tabeli)'; r.ambiguous = true; }
  }
  const relationships = overrides.relationships ? overrides.relationships.map(r => Object.assign({}, r)) : auto;
  for (const r of relationships) { const to = targets.find(x => x.name === r.to.table); if (to && !to.fks.includes(r.to.column)) to.fks.push(r.to.column); }
  const facts = targets.filter(x => x.kind === 'fakt'), dims = targets.filter(x => ['wymiar', 'kalendarz', 'slownik'].includes(x.kind));
  const snow = relationships.some(r => { const f = targets.find(x => x.name === r.from.table), t = targets.find(x => x.name === r.to.table); return f && t && f.kind !== 'fakt' && t.kind !== 'fakt'; });
  let schema, schemaWhy;
  if (tables.length === 1) { schema = 'pojedyncza tabela (płaska)'; schemaWhy = 'Przesłano jedną tabelę. Dla prostych raportów może zostać płaska, ale zalecane jest wydzielenie wymiarów (kalendarz, atrybuty o niskiej kardynalności), by uprościć DAX i umożliwić dodanie kolejnych źródeł.'; }
  else if (facts.length > 1) { schema = 'konstelacja faktów (wiele schematów gwiazdy ze wspólnymi wymiarami)'; schemaWhy = `Dane zawierają ${facts.length} tabel faktów o różnych poziomach szczegółowości. Zamiast łączyć je w jedną tabelę, każdy fakt ma własny grain, a porównania (np. plan vs wykonanie) liczone są miarami przez wspólne wymiary.`; }
  else if (facts.length === 1) { schema = 'schemat gwiazdy'; schemaWhy = 'Jedna tabela faktów otoczona wymiarami — optymalny układ dla VertiPaq i prostego DAX.'; }
  else { schema = 'brak tabeli faktów'; schemaWhy = 'Nie rozpoznano tabeli faktów. Potwierdź role tabel — możliwe, że dane to wyłącznie słowniki lub tabela faktów wymaga unpivot.'; }
  if (snow) schemaWhy += ' Część wymiarów jest połączona łańcuchowo (płatek śniegu) — rozważ spłaszczenie (merge atrybutów do wymiaru) dla prostszego modelu, o ile nie powoduje to duplikacji.';
  return { targets, relationships, autoRelationships: auto, schema, schemaWhy, userEdited: !!overrides.relationships, facts, dims, bySource };
}
