// Pytania do użytkownika generowane z niejednoznaczności w danych. Odpowiedzi są zapisywane i wpływają na rekomendacje.
import { ENTITIES } from './semantics.js';
export function buildQuestions(tables, sem, grains, mappings, model, relations, overrides) {
  const Q = []; const add = (q) => Q.push(Object.assign({ critical: false, options: [], answer: (overrides.decisions[q.id] || {}).answer || null, note: (overrides.decisions[q.id] || {}).note || '' }, q));
  const role = (t) => overrides.tableRole[t.id] || sem[t.id].role;
  for (const t of tables) {
    const g = grains[t.id]; const s = sem[t.id];
    if (!g.confirmed && (g.conf < 0.7 || !g.combo)) add({ id: 'q:grain:' + t.id, category: 'Poziom szczegółowości', text: `Co reprezentuje jeden rekord w tabeli „${t.fileName}${t.multiSheet ? ' / ' + t.sheet : ''}”?`, context: `Propozycja aplikacji: ${g.auto}. ` + (g.bestNonUnique && g.bestNonUnique.example ? `Kombinacja ${g.bestNonUnique.columns.join(' + ')} powtarza się (np. ${g.bestNonUnique.example.key.join(' | ')} × ${g.bestNonUnique.example.count}).` : ''), options: ['jedna transakcja / pozycja', 'agregat dzienny', 'agregat miesięczny', 'jeden obiekt (klient, produkt…)', 'inne — opiszę'], critical: role(t) === 'fakt', affects: 'grain, deduplikacja, miary' });
    if (s.roleConfidence < 0.6 && !overrides.tableRole[t.id]) add({ id: 'q:role:' + t.id, category: 'Struktura', text: `Jaką rolę pełni tabela „${t.fileName}”?`, context: `Propozycja: ${s.role} (pewność ${Math.round(s.roleConfidence * 100)}%). Powody: ${s.roleReasons.join('; ')}.`, options: ['fakt', 'wymiar', 'słownik', 'kalendarz', 'pomost'], critical: true, affects: 'projekt modelu', apply: 'role' });
    if (role(t) === 'fakt') {
      add({ id: 'q:delta:' + t.id, category: 'Zakres danych', text: `Czy plik „${t.fileName}” zawiera pełny zestaw danych, czy tylko zmiany (delta)?`, context: 'Od tego zależy, czy odświeżenie zastępuje dane, czy je dopisuje.', options: ['pełny zestaw', 'tylko nowe rekordy', 'zmiany i korekty'], affects: 'strategia odświeżania, incremental refresh' });
      add({ id: 'q:history:' + t.id, category: 'Historia', text: `Czy dane historyczne w „${t.fileName}” mogą się zmieniać (korekty wstecz)?`, context: 'Wpływa na okno odświeżania przyrostowego.', options: ['nie, są zamknięte', 'tak, do 1 miesiąca wstecz', 'tak, do 3 miesięcy', 'tak, bez ograniczeń'], affects: 'incremental refresh' });
      const mcols = t.columns.filter((c, i) => s.concepts[i].role === 'miara');
      for (const c of mcols.filter(c => c.nullCount > 0).slice(0, 2)) add({ id: 'q:null:' + t.id + ':' + c.name, category: 'Braki danych', text: `Czy brak wartości w „${c.name}” (${t.fileName}) oznacza zero, brak aktywności czy brak danych?`, context: `${c.nullCount} pustych z ${t.rowCount} wierszy.`, options: ['zero', 'brak aktywności', 'brak danych (nieznane)'], affects: 'Power Query (zamiana na 0 lub null), średnie i liczności' });
      if (s.wide.columns.length || ['budżet', 'plan', 'prognoza', 'cele'].includes(s.subtype) || g.timeLevel === 'miesiąc') add({ id: 'q:cumul:' + t.id, category: 'Znaczenie wartości', text: `Czy wartości w „${t.fileName}” są miesięczne, czy narastające (YTD)?`, context: g.timeLevel === 'miesiąc' || s.wide.columns.length ? 'Tabela ma dane na poziomie miesiąca.' : '', options: ['miesięczne', 'narastające'], critical: true, affects: 'miary sum i Time Intelligence' });
      if (s.wide.columns.length && !s.concepts.some(k => k.attr === 'rok')) add({ id: 'q:year:' + t.id, category: 'Znaczenie wartości', text: `Którego roku dotyczą kolumny miesięcy w „${t.fileName}”?`, context: 'Plik nie ma kolumny roku — potrzebny do zbudowania daty.', options: [String(new Date().getFullYear() - 1), String(new Date().getFullYear()), String(new Date().getFullYear() + 1)], critical: true, affects: 'parametr RokDanych w Power Query', apply: 'year' });
    }
    t.columns.forEach((c, i) => {
      const k = s.concepts[i];
      if (c.pii && c.pii.length) add({ id: 'q:pii:' + t.id + ':' + c.name, category: 'Dane osobowe', text: `Kolumna „${c.name}” (${t.fileName}) zawiera dane osobowe (${c.pii.map(p => p.kind).join(', ')}). Czy ma trafić do modelu?`, context: 'Dane osobowe w modelu wymagają podstawy prawnej, RLS/OLS i ograniczonego dostępu.', options: ['wyklucz z modelu', 'zostaw z ograniczeniem dostępu (OLS/RLS)', 'zamaskuj / pseudonimizuj'], critical: true, affects: 'Power Query (usunięcie kolumny), bezpieczeństwo', apply: 'pii', col: c.name, tableId: t.id });
      else if (k.ambiguous && k.role !== 'pusta' && c.distinct > 1) add({ id: 'q:meaning:' + t.id + ':' + c.name, category: 'Znaczenie kolumn', text: `Co oznacza kolumna „${c.name}” w „${t.fileName}”?`, context: `Propozycja: ${k.role} (pewność ${Math.round(k.conf * 100)}%) — ${k.reasons.join('; ')}. Przykłady: ${c.top.slice(0, 3).map(x => x.value).join(', ')}.`, options: ['identyfikator / kod', 'miara do sumowania', 'atrybut opisowy', 'data / okres', 'nieistotna — usuń'], affects: 'mapowanie, model, miary', apply: 'meaning', col: c.name, tableId: t.id });
    });
  }
  // unikalność identyfikatorów między systemami
  for (const g of mappings.filter(g => g.crossTable && g.role === 'klucz')) {
    const srcs = [...new Set(g.members.map(m => m.table))];
    if (srcs.length >= 2) {
      add({ id: 'q:idunique:' + g.std, category: 'Klucze', text: `Czy identyfikator „${g.std}” jest unikalny i spójny we wszystkich systemach (${srcs.join(', ')})?`, context: `Kolumny: ${g.members.map(m => m.table + '[' + m.column + ']').join(', ')}.` + (g.members.some(m => m.overlap != null && m.overlap < 0.95) ? ' Nakładanie wartości nie jest pełne.' : ''), options: ['tak, ten sam identyfikator', 'nie — potrzebna tabela mapująca', 'nie wiem'], critical: true, affects: 'relacje, tabela mapująca' });
      add({ id: 'q:master:' + g.std, category: 'Źródło nadrzędne', text: `Które źródło jest nadrzędne dla „${g.std.replace(/ID$/, '')}”?`, context: 'Przy konflikcie atrybutów (np. nazwa, region) aplikacja potrzebuje źródła prawdy.', options: srcs.concat(['brak — scalić z regułą']), affects: 'deduplikacja wymiaru, reguły scalania' });
    }
  }
  // plan vs wykonanie
  const facts = model.targets.filter(x => x.kind === 'fakt');
  const plan = facts.filter(f => ['budżet', 'plan', 'prognoza', 'cele'].includes(f.subtype)), act = facts.filter(f => ['sprzedaż', 'transakcje', 'koszty'].includes(f.subtype));
  if (plan.length && act.length) add({ id: 'q:planactual', category: 'Porównywalność', text: `Czy wartości planu (${plan.map(f => f.name).join(', ')}) mogą być porównywane z danymi rzeczywistymi (${act.map(f => f.name).join(', ')})?`, context: 'Sprawdź walutę, netto/brutto, definicję wartości i poziom szczegółowości.', options: ['tak, w pełni porównywalne', 'tak, po przeliczeniu (waluta/netto)', 'nie'], critical: true, affects: 'miary realizacji planu' });
  // relacje niejednoznaczne
  for (const r of model.relationships.filter(r => r.ambiguous)) add({ id: 'q:ambig:' + r.from.table + ':' + r.to.table, category: 'Relacje', text: `Która ścieżka filtrowania jest poprawna dla ${r.from.table} → ${r.to.table}?`, context: 'Aktywna relacja utworzyłaby drugą ścieżkę między tymi samymi tabelami. Np. region transakcji vs region klienta.', options: ['zostaw nieaktywną (USERELATIONSHIP w mierach)', 'aktywuj tę, dezaktywuj drugą', 'usuń relację'], affects: 'diagram modelu' });
  add({ id: 'q:global:refresh', category: 'Eksploatacja', text: 'Jaka jest oczekiwana częstotliwość odświeżania danych?', context: 'Wpływa na wybór architektury i trybu przechowywania.', options: ['raz w miesiącu', 'raz w tygodniu', 'codziennie', 'kilka razy dziennie', 'co godzinę', 'w czasie rzeczywistym'], critical: true, affects: 'architektura, tryb Import/Direct Lake/DirectQuery', apply: 'refresh' });
  add({ id: 'q:global:users', category: 'Eksploatacja', text: 'Ilu użytkowników będzie korzystało z modelu?', context: 'Wpływa na licencje, pojemność i architekturę.', options: ['do 10', '10–50', '50–200', '200–1000', 'ponad 1000'], critical: true, affects: 'architektura', apply: 'users' });
  if (model.targets.some(t => /Region|Jednostka|Uzytkownik/.test(t.name))) add({ id: 'q:global:rls', category: 'Bezpieczeństwo', text: 'Czy dostęp do danych ma być ograniczony (RLS), np. wg regionu lub przedstawiciela?', context: 'Model zawiera wymiary organizacyjne/geograficzne.', options: ['nie', 'tak, wg regionu', 'tak, wg użytkownika/przedstawiciela', 'tak, inna reguła'], affects: 'RLS w planie wdrożenia' });
  return Q;
}
export function decisionsFrom(questions) {
  const d = {};
  for (const q of questions) {
    if (!q.answer) continue;
    if (q.apply === 'refresh') d.refresh = q.answer;
    if (q.apply === 'users') d.users = q.answer;
    if (q.apply === 'year') d.dataYear = +q.answer;
  }
  return d;
}
