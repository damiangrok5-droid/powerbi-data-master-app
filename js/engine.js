// Silnik rekomendacji: z wyniku profilowania (worker) liczy wszystkie pochodne analizy z uwzględnieniem decyzji użytkownika.
import { analyzeTable } from './semantics.js';
import { columnQuality, tableQuality } from './quality.js';
import { describeGrain, grainRisks } from './grain.js';
import { computeRelations } from './relations.js';
import { computeMappings, stdNameMap } from './mapping.js';
import { buildModel } from './model.js';
import { buildQuestions } from './questions.js';
import { buildArchitecture } from './architecture.js';
import { buildPowerQuery } from './powerquery.js';
import { buildDax } from './dax.js';
import { buildPerformance } from './performance.js';
import { buildPlan } from './plan.js';

const ROLE_MAP = { 'fakt': 'fakt', 'wymiar': 'wymiar', 'słownik': 'slownik', 'kalendarz': 'kalendarz', 'pomost': 'pomost' };
const MEANING_MAP = { 'identyfikator / kod': 'klucz', 'miara do sumowania': 'miara', 'atrybut opisowy': 'atrybut', 'data / okres': 'okres' };

export function computeDerived(project) {
  const A = project.analysis; if (!A || !A.tables.length) return null;
  const ov = project.overrides; const dec = ov.decisions || {};
  const tables = A.tables;
  // decyzje wpływające na wejście
  const effOv = JSON.parse(JSON.stringify(ov));
  for (const [id, v] of Object.entries(dec)) {
    if (!v || !v.answer) continue;
    const parts = id.split(':');
    if (parts[1] === 'role' && ROLE_MAP[v.answer]) effOv.tableRole[parts.slice(2).join(':')] = ROLE_MAP[v.answer];
    if (parts[1] === 'pii' && /wyklucz/.test(v.answer)) { const col = parts[parts.length - 1]; const tid = parts.slice(2, -1).join(':'); (effOv.excludedColumns[tid] = effOv.excludedColumns[tid] || []).push(col); }
    if (parts[1] === 'meaning') { const col = parts[parts.length - 1]; const tid = parts.slice(2, -1).join(':'); if (/usuń/.test(v.answer)) (effOv.excludedColumns[tid] = effOv.excludedColumns[tid] || []).push(col); else if (MEANING_MAP[v.answer]) effOv.columnMeaning[tid + '|' + col] = MEANING_MAP[v.answer]; }
    if (parts[1] === 'grain' && v.note) effOv.grain[parts.slice(2).join(':')] = v.note;
  }
  const decisions = { refresh: dec['q:global:refresh'] && dec['q:global:refresh'].answer, users: dec['q:global:users'] && dec['q:global:users'].answer, dataYear: null };
  for (const [id, v] of Object.entries(dec)) if (id.startsWith('q:year:') && v && v.answer) decisions.dataYear = +v.answer;
  const sem = {}; const quality = { columns: {}, tables: {} }; const grains = {};
  for (const t of tables) {
    const s = analyzeTable(t);
    s.concepts.forEach((k, i) => { const o = effOv.columnMeaning[t.id + '|' + t.columns[i].name]; if (o) { k.role = o; k.conf = 1; k.ambiguous = false; k.reasons.unshift('potwierdzone przez użytkownika'); } });
    if (effOv.tableRole[t.id]) { s.role = effOv.tableRole[t.id]; s.roleConfidence = 1; s.roleReasons = ['ustawione przez użytkownika'].concat(s.roleReasons); }
    if (effOv.tableSubtype[t.id]) s.subtype = effOv.tableSubtype[t.id];
    sem[t.id] = s;
    const cq = t.columns.map((c, i) => columnQuality(c, s.concepts[i]));
    quality.columns[t.id] = cq; quality.tables[t.id] = tableQuality(t, cq, s);
    grains[t.id] = describeGrain(t, s, effOv.grain[t.id]);
  }
  const relationsAll = computeRelations(tables, sem, A.pairs);
  const mappings = computeMappings(tables, sem, A.pairs, effOv);
  const stdMap = stdNameMap(mappings);
  const model = buildModel({ tables, sem, relations: relationsAll, stdMap, grains, overrides: effOv, decisions });
  const relations = relationsAll.filter(r => model.bySource.get(r.oneTable) !== model.bySource.get(r.manyTable));
  const questions = buildQuestions(tables, sem, grains, mappings, model, relations, ov);
  const risks = grainRisks(model, tables, sem, relations, grains);
  const arch = buildArchitecture(tables, project.files, decisions);
  const pq = buildPowerQuery(model, tables, sem, project.files, decisions);
  const dax = buildDax(model, tables, sem);
  const perf = buildPerformance(model, tables, sem, arch);
  // dane osobowe jako ryzyka
  for (const t of tables) for (const c of t.columns) if (c.pii && c.pii.length) {
    const ex = (effOv.excludedColumns[t.id] || []).includes(c.name);
    risks.push({ category: 'dane osobowe / wrażliwe', severity: ex ? 'niskie' : 'wysokie', tables: [t.fileName], example: `Kolumna „${c.name}”: ${c.pii.map(p => p.kind + ' (' + p.basis + (p.share != null ? ', ' + Math.round(p.share * 100) + '% próbki' : '') + ')').join(', ')}${ex ? ' — wykluczona decyzją użytkownika' : ''}.`, fix: ex ? 'Kolumna zostanie usunięta w Power Query.' : 'Wyklucz z modelu, zamaskuj lub ogranicz dostęp (OLS/RLS); udokumentuj podstawę przetwarzania.' });
  }
  const D = { tables, sem, quality, grains, relations, mappings, stdMap, model, questions, risks, arch, pq, dax, perf, decisions, files: project.files, effOv };
  D.plan = buildPlan(D);
  // KPI
  const sources = new Set(project.files.map(f => f.source || 'Bez grupy')).size;
  const records = tables.reduce((a, t) => a + t.rowCount, 0), columns = tables.reduce((a, t) => a + t.colCount, 0);
  const qualityIssues = tables.reduce((a, t) => a + quality.tables[t.id].issues, 0);
  const dupRows = tables.reduce((a, t) => a + t.duplicates.duplicateRows, 0);
  const dupKeys = tables.reduce((a, t) => { const s = sem[t.id]; return a + t.columns.filter(c => c.name === s.pkCol && c.dupKeyCount > 0 && s.role !== 'fakt').reduce((x, c) => x + c.dupKeyCount, 0); }, 0);
  const openQ = questions.filter(q => !q.answer);
  const pendingMaps = mappings.filter(g => g.crossTable).reduce((a, g) => a + g.members.filter(m => m.needsConfirm && m.status === 'proponowane').length, 0);
  const decisionsNeeded = openQ.length + pendingMaps;
  // gotowość
  const avgQ = tables.reduce((a, t) => a + quality.tables[t.id].score, 0) / tables.length;
  const grainOk = tables.filter(t => grains[t.id].combo || grains[t.id].confirmed || sem[t.id].wide.columns.length).length / tables.length;
  const facts = model.targets.filter(t => t.kind === 'fakt');
  const connected = facts.length ? facts.filter(f => model.relationships.some(r => r.to.table === f.name && r.active)).length / facts.length : 0;
  const badRel = model.relationships.filter(r => r.cardinality === '*:*' || r.direction === 'both').length;
  const relScore = Math.max(0, connected * 100 - badRel * 15 - relations.filter(r => r.dupInKey).length * 5);
  const crit = questions.filter(q => q.critical); const critAns = crit.length ? crit.filter(q => q.answer).length / crit.length : 1;
  const crossMaps = mappings.filter(g => g.crossTable).flatMap(g => g.members); const mapOk = crossMaps.length ? crossMaps.filter(m => !m.needsConfirm || m.status !== 'proponowane').length / crossMaps.length : 1;
  const parts = [
    { name: 'Jakość danych', weight: 0.35, value: avgQ, basis: `średnia ocena ${tables.length} tabel` },
    { name: 'Ustalony poziom szczegółowości', weight: 0.15, value: grainOk * 100, basis: `${Math.round(grainOk * tables.length)} z ${tables.length} tabel` },
    { name: 'Relacje modelu', weight: 0.2, value: relScore, basis: `${Math.round(connected * facts.length)} z ${facts.length} faktów połączonych; problematyczne relacje: ${badRel}` },
    { name: 'Decyzje krytyczne', weight: 0.2, value: critAns * 100, basis: `${crit.filter(q => q.answer).length} z ${crit.length} odpowiedzi` },
    { name: 'Potwierdzone mapowania', weight: 0.1, value: mapOk * 100, basis: `${crossMaps.filter(m => !m.needsConfirm || m.status !== 'proponowane').length} z ${crossMaps.length} pewnych lub zatwierdzonych` }
  ];
  const readiness = Math.round(parts.reduce((a, p) => a + p.weight * Math.max(0, Math.min(100, p.value)), 0));
  D.kpi = { sources, tables: tables.length, records, columns, relations: model.relationships.length, qualityIssues, duplicates: dupRows + dupKeys, dupRows, dupKeys, decisionsNeeded, openQuestions: openQ.length, pendingMaps, readiness, readinessParts: parts };
  return D;
}
