// Mapowanie kolumn o podobnym znaczeniu (nazwy + nakładanie wartości) i standaryzacja nazw.
import { nameSim, TYPE_LABEL, PBI_TYPE } from './util.js';
import { ENTITIES } from './semantics.js';

export function suggestType(c, concept) {
  if (c.nonNull === 0) return 'text';
  if (concept && concept.role === 'klucz') return (c.leadingZero > 0 || c.detected === 'text' || c.detected === 'dec') ? 'text' : 'int';
  if (c.detected === 'int') return 'int';
  if (c.detected === 'dec') return concept && ['wartosc', 'koszt', 'cena', 'plan'].includes(concept.attr) ? 'fixed' : 'dec';
  if (c.detected === 'date') return 'date';
  if (c.detected === 'datetime') return c.timePart === 0 ? 'date' : 'datetime';
  if (c.detected === 'bool') return 'bool';
  return 'text';
}
export function businessMeaning(concept) {
  const e = concept.entity ? ENTITIES[concept.entity].label.toLowerCase() : null;
  switch (concept.role) {
    case 'klucz': return e ? `Identyfikator: ${e}` : 'Identyfikator (encja niejednoznaczna)';
    case 'miara': return ({ wartosc: 'Miara: wartość', ilosc: 'Miara: ilość', koszt: 'Miara: koszt', cena: 'Cena jednostkowa (nie sumować)', plan: 'Miara: plan / budżet / cel', czas_trwania: 'Miara: czas trwania' })[concept.attr] || 'Miara liczbowa (znaczenie do potwierdzenia)';
    case 'data': return 'Data zdarzenia / okresu';
    case 'okres': return 'Okres (rok / miesiąc / kwartał)';
    case 'flaga': return 'Status / flaga';
    case 'opis': return 'Opis / komentarz (wysoka kardynalność)';
    case 'pusta': return 'Kolumna pusta';
    default: return e ? (concept.attr === 'nazwa' ? `Nazwa: ${e}` : `Atrybut: ${e}`) : 'Atrybut opisowy';
  }
}
export function transformRule(c, concept, type) {
  const r = [];
  if (c.spaces > 0 || (concept.role === 'klucz' && c.detected === 'text')) r.push('Text.Trim');
  if (c.caseVariantGroups > 0 || (concept.role === 'klucz' && c.detected === 'text')) r.push('Text.Upper');
  if (c.leadingZero > 0) r.push('zachowaj jako tekst (zera wiodące)');
  if (c.placeholders > 0) r.push('„N/A”, „-”, „brak” → null');
  const ns = Object.keys(c.numStyles || {}); if (ns.includes('comma')) r.push('przecinek dziesiętny → typ liczbowy (kultura pl-PL)');
  if (c.numStyles && c.numStyles['waluta-tekst']) r.push('usuń jednostkę waluty');
  if (Object.keys(c.dateFormats || {}).length > 1) r.push('ujednolić formaty dat');
  if (c.detected === 'datetime' && c.timePart === 0) r.push('data/godzina → data');
  if (c.mismatches > 0) r.push('błędne wartości → null + raport');
  r.push('typ: ' + (PBI_TYPE[type] || type));
  return r.join('; ');
}

export function computeMappings(tables, sem, pairs, overrides) {
  // union-find
  const items = []; const idx = new Map();
  tables.forEach(t => t.columns.forEach((c, ci) => {
    const concept = sem[t.id].concepts[ci];
    if (concept.role === 'pusta') return;
    const key = concept.role === 'miara' ? concept.std + '|' + sem[t.id].subtype : concept.std;
    idx.set(t.id + '|' + c.name, items.length);
    items.push({ t, c, concept, key, parent: items.length });
  }));
  const find = (i) => { while (items[i].parent !== i) { items[i].parent = items[items[i].parent].parent; i = items[i].parent; } return i; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) items[b].parent = a; };
  const byKey = new Map();
  items.forEach((it, i) => { if (byKey.has(it.key)) union(byKey.get(it.key), i); else byKey.set(it.key, i); });
  const overlap = new Map();
  for (const p of pairs) {
    const a = idx.get(p.t1 + '|' + p.c1), b = idx.get(p.t2 + '|' + p.c2);
    if (a == null || b == null) continue;
    const ov = Math.max(p.contain1in2, p.contain2in1);
    overlap.set(a + '-' + b, ov); overlap.set(b + '-' + a, ov);
    const ra = items[a].concept.role, rb = items[b].concept.role;
    if (ov >= 0.8 && Math.min(p.distinct1, p.distinct2) >= 3 && (ra === 'klucz' || rb === 'klucz') && (ra === 'klucz' || ra === 'atrybut') && (rb === 'klucz' || rb === 'atrybut')) union(a, b);
  }
  const groups = new Map();
  items.forEach((it, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  const out = [];
  for (const [root, members] of groups) {
    // nazwa standardowa: z członka z najwyższą pewnością pojęcia, preferuj z encją
    const anchor = members.slice().sort((a, b) => (items[b].concept.entity ? 1 : 0) - (items[a].concept.entity ? 1 : 0) || items[b].concept.conf - items[a].concept.conf)[0];
    const std = items[anchor].concept.std;
    const tablesIn = new Set(members.map(i => items[i].t.id));
    const rows = members.map(i => {
      const it = items[i];
      const type = suggestType(it.c, it.concept);
      let sim = 0, ov = null;
      for (const j of members) if (j !== i) { sim = Math.max(sim, nameSim(it.c.name, items[j].c.name)); const o = overlap.get(i + '-' + j); if (o != null) ov = Math.max(ov || 0, o); }
      if (members.length === 1) sim = 1;
      const keyish = it.concept.role === 'klucz';
      let conf = 0.45 * it.concept.conf + 0.25 * sim + 0.3 * (ov != null ? ov : (keyish && members.length > 1 ? 0.3 : 0.6));
      if (it.key !== items[anchor].key) conf -= 0.05;
      conf = Math.max(0.1, Math.min(0.98, conf));
      const id = it.t.id + '|' + it.c.name;
      const ovr = overrides.mappings[id] || {};
      return {
        id, tableId: it.t.id, table: it.t.fileName + (it.t.multiSheet ? ' / ' + it.t.sheet : ''), column: it.c.name, std: ovr.std || std, autoStd: std,
        type, typeLabel: PBI_TYPE[type], detected: TYPE_LABEL[it.c.detected] || it.c.detected, meaning: businessMeaning(it.concept), rule: transformRule(it.c, it.concept, type),
        confidence: conf, overlap: ov, examples: it.c.top.slice(0, 3).map(x => x.value), needsConfirm: conf < 0.8 || it.concept.ambiguous || (ov != null && ov < 0.9 && keyish),
        status: ovr.status || 'proponowane', role: it.concept.role
      };
    });
    out.push({ id: 'grp_' + std + '_' + root, std, members: rows, crossTable: tablesIn.size > 1, role: items[anchor].concept.role });
  }
  out.sort((a, b) => (b.crossTable - a.crossTable) || b.members.length - a.members.length || a.std.localeCompare(b.std));
  return out;
}
// mapa: tableId|kolumna -> nazwa docelowa (z uwzględnieniem odrzuceń)
export function stdNameMap(mappings) {
  const m = new Map();
  for (const g of mappings) for (const r of g.members) m.set(r.id, r.status === 'odrzucone' ? r.column : r.std);
  return m;
}
