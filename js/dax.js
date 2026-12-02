// Katalog miar DAX generowany z wykrytych kolumn liczbowych, kluczy i dat; odróżnia miary od kolumn obliczeniowych.
import { daxTable, daxCol, fmtNum, stripDiacritics } from './util.js';
const ACTUAL = ['sprzedaż', 'transakcje', 'koszty', 'wizyty'], PLAN = ['budżet', 'plan', 'cele', 'prognoza'];
const tech = (s) => stripDiacritics(s).replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('');

export function buildDax(model, tables, sem) {
  const measures = []; const calcCols = [];
  const cal = model.targets.find(t => t.kind === 'kalendarz');
  const M = (o) => measures.push(Object.assign({ table: '_Miary', kind: 'miara', format: '#,0.00' }, o));
  const ref = (name) => '[' + tech(name) + ']';
  const mainByFact = new Map();
  for (const f of model.targets.filter(t => t.kind === 'fakt')) {
    const label = f.name.replace(/^Fakt /, '');
    const ft = daxTable(f.name);
    const srcTables = (f.appendIds || [f.sourceId]).map(id => tables.find(t => t.id === id)).filter(Boolean);
    const sumOf = (src) => { let s = 0, ok = false; for (const t of srcTables) { const c = t.columns.find(cc => cc.name === src); if (c && c.sum != null) { s += c.sum; ok = true; } } return ok ? s : null; };
    const wide = srcTables[0] && sem[srcTables[0].id].wide.columns.length ? sem[srcTables[0].id].wide.columns : [];
    let mcols = f.columns.filter(c => !c.drop && c.role === 'miara' && c.name !== 'Wartosc' || (c.role === 'miara' && c.name === 'Wartosc' && !c.drop));
    mcols = mcols.filter((c, i, a) => a.findIndex(x => x.name === c.name) === i).slice(0, 5);
    const rows = srcTables.reduce((a, t) => a + t.rowCount, 0);
    const cntName = `Liczba wierszy ${label}`;
    M({ business: cntName, technical: tech(cntName), category: 'liczności', description: `Liczba rekordów w ${f.name} (${f.grain.text || ''})`, dax: `COUNTROWS(${ft})`, format: '#,0', requires: '—', assumptions: 'Jeden wiersz = jeden rekord grain (po deduplikacji)', interpretation: 'Pokazuje, ile zdarzeń/rekordów przypada na wybrany kontekst filtrów (np. miesiąc, produkt).', validation: `Bez filtrów: ${fmtNum(rows)} (liczba wierszy w źródle${f.dedup && /Wykryto/.test(f.dedup) ? ' przed deduplikacją' : ''})`, fact: f.name });
    let main = null;
    for (const c of mcols) {
      const isPrice = /cena|price|stawka|rate/i.test(c.name);
      const nm = isPrice ? `Średnia ${c.name} ${label}` : `${label} ${c.name}`;
      const total = c.name === 'Wartosc' && wide.length ? wide.reduce((a, w) => a + (sumOf(w) || 0), 0) : sumOf(c.source);
      M({ business: isPrice ? `Średnia ${c.name} (${label})` : `Suma ${c.name} (${label})`, technical: tech(nm), category: isPrice ? 'średnie' : 'sumy', description: isPrice ? 'Cena jednostkowa — nie sumuj, uśredniaj (lub licz średnią ważoną ilością)' : `Suma kolumny ${c.name}`, dax: isPrice ? `AVERAGE(${daxCol(f.name, c.name)})` : `SUM(${daxCol(f.name, c.name)})`, format: '#,0.00', requires: '—', assumptions: c.name === 'Wartosc' && wide.length ? 'Wartości miesięczne (nie narastające) — do potwierdzenia' : 'Wartości addytywne (można sumować po wszystkich wymiarach)', interpretation: isPrice ? 'Średnia cena w bieżącym kontekście.' : `Łączna ${c.name.toLowerCase()} dla wybranych filtrów.`, validation: total != null && !isPrice ? `Bez filtrów: ${fmtNum(total)} (suma ze źródła)` : 'Porównaj z wartością policzoną w pliku źródłowym', fact: f.name, base: !isPrice });
      if (!isPrice && !main) main = { name: nm, col: c.name, total };
    }
    if (!main) main = { name: cntName, col: null }; mainByFact.set(f.name, { main, label, f });
    if (main.col) {
      M({ business: `Średnia ${main.col} na wiersz (${label})`, technical: tech(`Srednia ${main.col} ${label}`), category: 'średnie', description: 'Średnia wartość pojedynczego rekordu', dax: `AVERAGE(${daxCol(f.name, main.col)})`, requires: '—', assumptions: '', interpretation: 'Typowa wartość jednego rekordu (np. pozycji).', validation: 'Suma / liczba wierszy w tym samym kontekście', fact: f.name });
      M({ business: `Mediana ${main.col} (${label})`, technical: tech(`Mediana ${main.col} ${label}`), category: 'mediany', description: 'Mediana — odporna na wartości skrajne', dax: `MEDIAN(${daxCol(f.name, main.col)})`, requires: '—', assumptions: '', interpretation: 'Połowa rekordów ma wartość niższą, połowa wyższą.', validation: 'Porównaj z medianą w Excelu dla tego samego filtra', fact: f.name });
      M({ business: `Min ${main.col} (${label})`, technical: tech(`Min ${main.col} ${label}`), category: 'min / max', description: 'Najmniejsza wartość', dax: `MIN(${daxCol(f.name, main.col)})`, requires: '—', assumptions: '', interpretation: 'Najniższa wartość w kontekście — pomaga wykryć zwroty/korekty (ujemne).', validation: 'Zgodna z profilem kolumny', fact: f.name });
      M({ business: `Max ${main.col} (${label})`, technical: tech(`Max ${main.col} ${label}`), category: 'min / max', description: 'Największa wartość', dax: `MAX(${daxCol(f.name, main.col)})`, requires: '—', assumptions: '', interpretation: 'Najwyższa wartość w kontekście.', validation: 'Zgodna z profilem kolumny', fact: f.name });
    }
    // DISTINCTCOUNT po kluczach obcych
    const rels = model.relationships.filter(r => r.to.table === f.name);
    const dimRels = rels.filter(r => { const d = model.targets.find(t => t.name === r.from.table); return d && d.kind !== 'kalendarz'; });
    for (const r of dimRels.slice(0, 4)) {
      const nm = `Liczba ${r.from.table.replace(/^Dim /, '')} (${label})`;
      M({ business: nm, technical: tech(nm), category: 'DISTINCTCOUNT', description: `Liczba różnych wartości ${r.to.column} w ${f.name}`, dax: `DISTINCTCOUNT(${daxCol(f.name, r.to.column)})`, format: '#,0', requires: `${r.from.table}[${r.from.column}] 1:* ${f.name}[${r.to.column}]`, assumptions: 'Klucz po standaryzacji (Trim/Upper)', interpretation: `Ilu różnych (${r.from.table.replace(/^Dim /, '').toLowerCase()}) miało co najmniej jeden rekord w kontekście.`, validation: 'Porównaj z liczbą unikalnych wartości w profilu kolumny', fact: f.name });
      if (main.col) {
        const nm2 = `${main.col} na ${r.from.table.replace(/^Dim /, '')} (${label})`;
        M({ business: nm2, technical: tech(nm2), category: 'wskaźniki wykorzystania', description: `Średnia ${main.col} przypadająca na jeden element wymiaru ${r.from.table}`, dax: `DIVIDE(${ref(main.name)}, ${ref(nm)})`, requires: 'jak wyżej', assumptions: '', interpretation: 'Intensywność / wykorzystanie na jednostkę (np. sprzedaż na klienta).', validation: 'Suma / liczba unikalnych w tym samym filtrze', fact: f.name });
      }
    }
    const shareDim = dimRels[0];
    if (shareDim && main.col) {
      const d = model.targets.find(t => t.name === shareDim.from.table);
      M({ business: `Udział % ${main.col} (${label})`, technical: tech(`Udzial ${main.col} ${label}`), category: 'udziały procentowe', description: `Udział bieżącego elementu ${d.name} w całości`, dax: `DIVIDE(\n    ${ref(main.name)},\n    CALCULATE(${ref(main.name)}, REMOVEFILTERS(${daxTable(d.name)}))\n)`, format: '0.0%', requires: `${d.name} → ${f.name}`, assumptions: 'Udział liczony względem wszystkich elementów wymiaru przy zachowaniu pozostałych filtrów', interpretation: 'Np. 12,5% oznacza, że wybrany element odpowiada za 1/8 wartości w kontekście.', validation: 'Suma udziałów w tabeli z tym wymiarem = 100%', fact: f.name });
      const rankCol = d.columns.find(c => /nazwa|name/i.test(c.name) && !c.drop) || d.columns.find(c => c.role === 'klucz') || { name: shareDim.from.column };
      M({ business: `Ranking ${d.name.replace(/^Dim /, '')} wg ${main.col} (${label})`, technical: tech(`Ranking ${d.name} ${main.col}`), category: 'rankingi', description: 'Pozycja elementu wymiaru według miary', dax: `IF(\n    ISINSCOPE(${daxCol(d.name, rankCol.name)}),\n    RANKX(ALLSELECTED(${daxCol(d.name, rankCol.name)}), ${ref(main.name)}, , DESC, Dense)\n)`, format: '#,0', requires: `${d.name} → ${f.name}`, assumptions: 'Ranking w obrębie aktualnie wybranych elementów', interpretation: '1 = najwyższa wartość.', validation: 'Posortuj tabelę po mierze i porównaj kolejność', fact: f.name });
    }
    // Time intelligence
    const calRel = cal && rels.find(r => r.from.table === cal.name && r.active);
    if (calRel && main.col) {
      const D = daxCol(cal.name, 'Data'); const monthly = /miesięczne/.test(calRel.reason);
      const ti = [
        ['Poprzedni miesiąc', 'PM', `CALCULATE(${ref(main.name)}, DATEADD(${D}, -1, MONTH))`, 'poprzedni miesiąc', '#,0.00'],
        ['Poprzedni rok', 'PY', `CALCULATE(${ref(main.name)}, SAMEPERIODLASTYEAR(${D}))`, 'poprzedni rok', '#,0.00'],
        ['Zmiana m/m %', 'MoM', `VAR Biezacy = ${ref(main.name)}\nVAR Poprzedni = CALCULATE(${ref(main.name)}, DATEADD(${D}, -1, MONTH))\nRETURN DIVIDE(Biezacy - Poprzedni, Poprzedni)`, 'zmiana okres do okresu', '0.0%'],
        ['Dynamika r/r %', 'YoY', `VAR Biezacy = ${ref(main.name)}\nVAR RokTemu = CALCULATE(${ref(main.name)}, SAMEPERIODLASTYEAR(${D}))\nRETURN DIVIDE(Biezacy - RokTemu, RokTemu)`, 'dynamika wzrostu', '0.0%'],
        ...(monthly ? [] : [['MTD', 'MTD', `TOTALMTD(${ref(main.name)}, ${D})`, 'MTD', '#,0.00']]),
        ['QTD', 'QTD', `TOTALQTD(${ref(main.name)}, ${D})`, 'QTD', '#,0.00'],
        ['YTD', 'YTD', `TOTALYTD(${ref(main.name)}, ${D})`, 'YTD', '#,0.00'],
        ['Rolling 3M', 'R3M', `CALCULATE(${ref(main.name)}, DATESINPERIOD(${D}, MAX(${D}), -3, MONTH))`, 'rolling 3 miesiące', '#,0.00'],
        ['Rolling 6M', 'R6M', `CALCULATE(${ref(main.name)}, DATESINPERIOD(${D}, MAX(${D}), -6, MONTH))`, 'rolling 6 miesięcy', '#,0.00'],
        ['Rolling 12M', 'R12M', `CALCULATE(${ref(main.name)}, DATESINPERIOD(${D}, MAX(${D}), -12, MONTH))`, 'rolling 12 miesięcy', '#,0.00']
      ];
      for (const [nm, code, dax, cat, fmt] of ti) M({ business: `${main.col} ${nm} (${label})`, technical: tech(`${main.col} ${label} ${code}`), category: cat, description: `${nm} dla miary ${main.name}`, dax, format: fmt, requires: `${cal.name}[Data] 1:* ${f.name}[${calRel.to.column}] (aktywna), tabela oznaczona jako tabela dat`, assumptions: 'Kalendarz ciągły, pełne lata; ' + (monthly ? 'dane miesięczne — MTD pominięto' : 'dane dzienne'), interpretation: nm.includes('%') ? 'Np. 8% oznacza wzrost o 8% względem okresu porównawczego.' : `Wartość ${nm.toLowerCase()} w kontekście wybranej daty.`, validation: 'Sprawdź ręcznie dla jednego miesiąca: porównaj z sumą z pliku za odpowiedni okres', fact: f.name });
    }
    // KPI jakości danych
    for (const r of dimRels.slice(0, 3)) {
      const nm = `% bez dopasowania w ${r.from.table} (${label})`;
      M({ business: nm, technical: tech(`DQ Bez Dopasowania ${r.from.table} ${label}`), category: 'KPI jakości danych', description: `Udział wierszy ${f.name}, dla których ${r.to.column} nie istnieje w ${r.from.table}`, dax: `DIVIDE(\n    COUNTROWS(FILTER(${ft}, ISBLANK(RELATED(${daxCol(r.from.table, r.from.column)})))),\n    COUNTROWS(${ft})\n)`, format: '0.00%', requires: `${r.from.table} → ${f.name}`, assumptions: '', interpretation: '0% = pełna spójność; wartość > 0 oznacza klucze bez opisu w wymiarze.', validation: 'Porównaj z liczbą sierot wykrytą w sekcji Relacje', fact: f.name });
    }
    const dateCol = f.columns.find(c => c.role === 'data' && !c.drop);
    if (dateCol) M({ business: `Ostatnia data w danych (${label})`, technical: tech(`DQ Ostatnia Data ${label}`), category: 'KPI jakości danych', description: 'Najnowsza data zdarzenia — kontrola kompletności', dax: `MAX(${daxCol(f.name, dateCol.name)})`, format: 'yyyy-mm-dd', requires: '—', assumptions: '', interpretation: 'Jeżeli data jest starsza niż oczekiwana, dostawa danych jest niepełna.', validation: `Porównaj z maksimum w profilu kolumny ${dateCol.source || dateCol.name}`, fact: f.name });
    M({ business: `Data załadowania (${label})`, technical: tech(`DQ Data Zaladowania ${label}`), category: 'KPI jakości danych', description: 'Moment ostatniego odświeżenia danych', dax: `MAX(${daxCol(f.name, 'DataZaladowania')})`, format: 'yyyy-mm-dd hh:nn', requires: 'kolumna DataZaladowania z Power Query', assumptions: '', interpretation: 'Świeżość danych w raporcie.', validation: 'Zgodna z historią odświeżeń w usłudze', fact: f.name });
  }
  // Plan vs wykonanie
  const facts = [...mainByFact.values()];
  const actual = facts.filter(x => ACTUAL.includes(x.f.subtype) && x.main.col), plan = facts.filter(x => PLAN.includes(x.f.subtype) && x.main.col);
  for (const a of actual) for (const p of plan) {
    const sharedDims = model.relationships.filter(r => r.to.table === a.f.name).map(r => r.from.table).filter(d => model.relationships.some(r => r.to.table === p.f.name && r.from.table === d));
    const req = sharedDims.length ? 'wspólne wymiary: ' + sharedDims.join(', ') : 'BRAK wspólnych wymiarów — porównanie tylko na poziomie całości';
    const base = { category: 'realizacja celu / odchylenie od planu', requires: req, assumptions: 'Plan i wykonanie w tej samej walucie, netto/brutto i definicji — do potwierdzenia (sekcja Pytania)', fact: a.f.name + ' + ' + p.f.name };
    M(Object.assign({}, base, { business: `Realizacja planu % (${a.label} vs ${p.label})`, technical: tech(`Realizacja ${a.label} ${p.label}`), description: 'Wykonanie / plan', dax: `DIVIDE(${ref(a.main.name)}, ${ref(p.main.name)})`, format: '0.0%', interpretation: 'Np. 104% = plan przekroczony o 4%.', validation: a.main.total != null && p.main.total != null ? `Bez filtrów: ${fmtNum(a.main.total)} / ${fmtNum(p.main.total)}` : 'Porównaj z ręcznym wyliczeniem dla jednego miesiąca' }));
    M(Object.assign({}, base, { business: `Odchylenie od planu (${a.label} vs ${p.label})`, technical: tech(`Odchylenie ${a.label} ${p.label}`), description: 'Wykonanie − plan', dax: `${ref(a.main.name)} - ${ref(p.main.name)}`, format: '#,0.00', interpretation: 'Wartość ujemna = poniżej planu.', validation: 'Różnica sum w tym samym filtrze' }));
    M(Object.assign({}, base, { business: `Odchylenie od planu % (${a.label} vs ${p.label})`, technical: tech(`Odchylenie Proc ${a.label} ${p.label}`), description: '(Wykonanie − plan) / plan', dax: `DIVIDE(${ref(a.main.name)} - ${ref(p.main.name)}, ${ref(p.main.name)})`, format: '0.0%', interpretation: 'Np. −6% = 6% poniżej planu.', validation: 'Zgodne z Realizacja% − 100%' }));
  }
  // porównanie źródeł: ta sama miara w dwóch faktach tego samego typu
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) {
    const A = facts[i], B = facts[j];
    if (A.main.col && A.main.col === B.main.col && A.f.subtype === B.f.subtype) M({ business: `Różnica ${A.main.col}: ${A.label} vs ${B.label}`, technical: tech(`Roznica Zrodel ${A.label} ${B.label}`), category: 'porównania pomiędzy źródłami', description: 'Kontrola zgodności dwóch źródeł tej samej miary', dax: `${ref(A.main.name)} - ${ref(B.main.name)}`, requires: 'wspólne wymiary', assumptions: 'Oba źródła opisują to samo zjawisko', interpretation: '0 = źródła zgodne.', validation: 'Porównaj sumy w plikach', fact: A.f.name + ' + ' + B.f.name });
  }
  // kolumny obliczeniowe (świadomie wyróżnione)
  if (cal) calcCols.push({ business: 'Rok-Miesiąc (sortowanie)', table: cal.name, dax: `FORMAT(${daxCol(cal.name, 'Data')}, "YYYY-MM")`, kind: 'kolumna obliczeniowa', why: 'Atrybut statyczny wiersza używany na osiach i w slicerach — tu kolumna jest właściwa, ale lepiej utworzyć ją w Power Query (już w kodzie M kalendarza).' });
  for (const f of model.targets.filter(t => t.kind === 'fakt')) {
    const mc = f.columns.find(c => c.role === 'miara' && !c.drop);
    if (mc) calcCols.push({ business: `Przedział wartości (${f.name.replace(/^Fakt /, '')})`, table: f.name, dax: `SWITCH(TRUE(),\n    ${daxCol(f.name, mc.name)} < 0, "Korekta",\n    ${daxCol(f.name, mc.name)} < 100, "Mała",\n    ${daxCol(f.name, mc.name)} < 1000, "Średnia",\n    "Duża")`, kind: 'kolumna obliczeniowa', why: 'Segmentacja pojedynczego wiersza do filtrowania — kolumna, nie miara. Progi są przykładowe (założenie) — ustal je biznesowo. Rozważ Power Query, by nie zwiększać czasu przeliczania modelu.' });
  }
  return { measures, calcCols, note: 'Miary umieść w tabeli _Miary. Preferuj miary nad kolumnami obliczeniowymi — liczą się dynamicznie w kontekście filtrów i nie zajmują pamięci.' };
}
