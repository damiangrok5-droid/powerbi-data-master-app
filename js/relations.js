// Kandydaci relacji z rzeczywistego nakładania wartości: kardynalność, sieroty, przykłady zwielokrotnienia.
import { nameSim } from './util.js';
export function computeRelations(tables, sem, pairs) {
  const tById = new Map(tables.map(t => [t.id, t]));
  const out = [];
  for (const p of pairs) {
    const t1 = tById.get(p.t1), t2 = tById.get(p.t2); if (!t1 || !t2) continue;
    const c1 = t1.columns.find(c => c.name === p.c1), c2 = t2.columns.find(c => c.name === p.c2);
    const k1 = sem[t1.id].concepts[t1.columns.indexOf(c1)], k2 = sem[t2.id].concepts[t2.columns.indexOf(c2)];
    if (Math.max(p.distinct1, p.distinct2) < 3 && !p.hinted) continue; // stałe / binarne — bez sensu jako klucz
    if (k1.role === 'miara' || k2.role === 'miara' || k1.role === 'opis' || k2.role === 'opis') continue;
    if (c1.detected === 'int' && c2.detected === 'int' && k1.role !== 'klucz' && k2.role !== 'klucz') continue;
    const sim = nameSim(p.c1, p.c2);
    const sameConcept = k1.entity && k1.entity === k2.entity;
    const nearly1 = !p.unique1 && c1.uniquePct >= 0.97 && c1.nullCount === 0, nearly2 = !p.unique2 && c2.uniquePct >= 0.97 && c2.nullCount === 0;
    let one = null, many = null, card = null, containment = 0, dupInKey = false;
    if ((p.unique1 || nearly1) && p.contain2in1 >= 0.5 && !(p.unique2 && !p.unique1)) { one = 1; containment = p.contain2in1; dupInKey = nearly1; }
    else if ((p.unique2 || nearly2) && p.contain1in2 >= 0.5) { one = 2; containment = p.contain1in2; dupInKey = nearly2; }
    if (one) { many = one === 1 ? 2 : 1; card = (p.unique1 && p.unique2) ? '1:1' : '1:*'; }
    else card = '*:*';
    const oneT = one === 2 ? t2 : t1, manyT = one === 2 ? t1 : t2;
    const oneC = one === 2 ? p.c2 : p.c1, manyC = one === 2 ? p.c1 : p.c2;
    if (card === '*:*') containment = Math.max(p.contain1in2, p.contain2in1);
    let conf = 0.5 * containment + 0.25 * (sameConcept ? 1 : sim) + 0.25 * (card === '*:*' ? 0.2 : dupInKey ? 0.5 : 1);
    if (p.normalizedMatch) conf -= 0.05;
    conf = Math.max(0.1, Math.min(0.98, conf));
    if (conf < 0.4 && !p.hinted) continue;
    const orphans = one === 1 ? { est: p.orphan2Est, ex: p.orphans2 } : one === 2 ? { est: p.orphan1Est, ex: p.orphans1 } : null;
    const risks = [];
    if (card === '*:*') risks.push({ kind: 'wiele-do-wielu', text: `Żadna strona nie jest unikalna (${p.c1}: ${p.distinct1} wartości na ${p.rows1} wierszy; ${p.c2}: ${p.distinct2} na ${p.rows2}).` + (p.fan ? ` Przykład: wartość „${p.fan.value}” występuje ${p.fan.countA}× w ${t1.fileName} i ${p.fan.countB}× w ${t2.fileName} — złączenie da ${p.fan.product} wierszy dla tej jednej wartości.` : ''), fix: 'Nie łącz tabel bezpośrednio. Wydziel wspólny wymiar z unikalnymi wartościami (lub tabelę pomostową) i połącz obie tabele relacją 1:* do tego wymiaru.' });
    if (dupInKey) { const cc = one === 1 ? c1 : c2; const ex = cc.dupKeyExamples[0]; risks.push({ kind: 'duplikaty klucza', text: `Klucz ${oneC} w ${oneT.fileName} nie jest w pełni unikalny (${cc.dupKeyCount} powtórzeń${ex ? `, np. „${ex.value}” × ${ex.count}` : ''}). Złączenie zwielokrotni wiersze faktów i zawyży sumy.`, fix: `Deduplikacja ${oneT.fileName} po ${oneC} (reguła: zachowaj najnowszy / pierwszy rekord) przed utworzeniem relacji 1:*.` }); }
    if (orphans && orphans.est > 0) risks.push({ kind: 'brak w wymiarze', text: `Ok. ${orphans.est} wartości ${manyC} z ${manyT.fileName} nie występuje w ${oneT.fileName} (np. ${orphans.ex.slice(0, 3).map(x => '„' + x + '”').join(', ')}). W raporcie trafią do pozycji „(puste)”.`, fix: 'Uzupełnij wymiar o brakujące klucze (rekord „Nieznany”) lub popraw dane źródłowe; monitoruj miarą KPI jakości.' });
    if (p.normalizedMatch) risks.push({ kind: 'normalizacja', text: 'Dopasowanie po normalizacji (spacje, wielkość liter lub zera wiodące).', fix: 'Zastosuj Text.Trim / Text.Upper i ujednolicenie zer wiodących w obu tabelach przed relacją.' });
    out.push({ id: [p.t1, p.c1, p.t2, p.c2].join('|'), oneTable: one ? oneT.id : t1.id, oneCol: one ? oneC : p.c1, manyTable: one ? manyT.id : t2.id, manyCol: one ? manyC : p.c2, card, confidence: conf, containment, sim, sameConcept, pair: p, risks, dupInKey, orphans });
  }
  out.sort((a, b) => b.confidence - a.confidence);
  return out;
}
