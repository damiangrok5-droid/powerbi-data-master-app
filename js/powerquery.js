// Transformacje Power Query: lista kroków (z instrukcją w interfejsie, uzasadnieniem i wpływem na wydajność) oraz kod M.
import { mIdent, mStr, M_TYPE } from './util.js';
import { MONTH_INDEX } from './semantics.js';
const DOTNET = { 'RRRR-MM-DD': 'yyyy-MM-dd', 'DD.MM.RRRR': 'dd.MM.yyyy', 'DD/MM/RRRR': 'dd/MM/yyyy', 'MM/DD/RRRR': 'MM/dd/yyyy', 'RRRR/MM/DD': 'yyyy/MM/dd', 'DD-MM-RRRR': 'dd-MM-yyyy', 'MM-DD-RRRR': 'MM-dd-yyyy', 'RRRR-MM': 'yyyy-MM' };
const ENC = { 'utf-8': 65001, 'windows-1250': 1250, 'iso-8859-2': 28592, 'utf-16le': 1200, 'utf-16be': 1201 };
const list = (arr) => '{' + arr.map(mStr).join(', ') + '}';

function sourceSteps(t, file) {
  const ext = (file && file.ext) || t.fileName.split('.').pop().toLowerCase();
  const path = `FolderDanych & ${mStr(t.fileName)}`; const steps = [];
  const h = (t.options && (t.options.headerRows && t.options.headerRows[t.sheet] || t.options.headerRow)) || 1;
  if (['csv', 'txt', 'tsv'].includes(ext)) {
    const sep = t.separator === '\t' ? '#(tab)' : (t.separator || ',');
    steps.push({ id: 'Zrodlo', m: `Csv.Document(File.Contents(${path}), [Delimiter=${mStr(sep)}, Columns=${t.colCount}, Encoding=${ENC[t.encoding] || 65001}, QuoteStyle=QuoteStyle.Csv])`, title: 'Połącz z plikiem tekstowym', ui: 'Narzędzia główne → Pobierz dane → Tekst/CSV; wskaż plik, ustaw „Pochodzenie pliku” (' + (t.encoding || 'UTF-8') + ') i „Ogranicznik” (' + (t.separator === '\t' ? 'tabulator' : t.separator || ',') + ')', why: 'Odczyt pliku z wykrytym kodowaniem i separatorem', perf: 'niski', io: 'plik → tabela tekstowa' });
    if (h > 1) steps.push({ id: 'PominieteWiersze', m: `Table.Skip(Zrodlo, ${h - 1})`, title: 'Usuń wiersze nad nagłówkiem', ui: 'Narzędzia główne → Usuń wiersze → Usuń górne wiersze (' + (h - 1) + ')', why: 'Nagłówek jest w wierszu ' + h, perf: 'niski', io: '' });
    steps.push({ id: 'Naglowki', m: `Table.PromoteHeaders(${h > 1 ? 'PominieteWiersze' : 'Zrodlo'}, [PromoteAllScalars=true])`, title: 'Użyj pierwszego wiersza jako nagłówków', ui: 'Narzędzia główne → Użyj pierwszego wiersza jako nagłówków', why: 'Nazwy kolumn z pliku', perf: 'niski', io: '' });
  } else if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'].includes(ext)) {
    steps.push({ id: 'Zrodlo', m: `Excel.Workbook(File.Contents(${path}), null, true)`, title: 'Połącz ze skoroszytem', ui: 'Narzędzia główne → Pobierz dane → Skoroszyt programu Excel; w Nawigatorze zaznacz arkusz „' + t.sheet + '”', why: 'Odczyt arkusza', perf: 'niski', io: '' });
    steps.push({ id: 'Arkusz', m: `Zrodlo{[Item=${mStr(t.sheet)}, Kind="Sheet"]}[Data]`, title: 'Wybierz arkusz', ui: 'Nawigator → ' + t.sheet, why: 'Arkusz wskazany przy imporcie', perf: 'niski', io: '' });
    if (h > 1) steps.push({ id: 'PominieteWiersze', m: `Table.Skip(Arkusz, ${h - 1})`, title: 'Usuń wiersze nad nagłówkiem', ui: 'Narzędzia główne → Usuń wiersze → Usuń górne wiersze', why: 'Nagłówek w wierszu ' + h, perf: 'niski', io: '' });
    steps.push({ id: 'Naglowki', m: `Table.PromoteHeaders(${h > 1 ? 'PominieteWiersze' : 'Arkusz'}, [PromoteAllScalars=true])`, title: 'Nagłówki', ui: 'Narzędzia główne → Użyj pierwszego wiersza jako nagłówków', why: 'Nazwy kolumn', perf: 'niski', io: '' });
  } else if (['json', 'ndjson', 'jsonl'].includes(ext)) {
    steps.push({ id: 'Zrodlo', m: `Json.Document(File.Contents(${path}))`, title: 'Połącz z plikiem JSON', ui: 'Pobierz dane → JSON', why: 'Odczyt dokumentu JSON', perf: 'niski', io: '' });
    const inner = t.sheet && t.sheet !== 'dane' ? `Zrodlo[${t.sheet}]` : 'Zrodlo';
    steps.push({ id: 'Naglowki', m: `Table.FromRecords(${inner}, null, MissingField.UseNull)`, title: 'Lista rekordów → tabela', ui: 'Narzędzia listy → Do tabeli; następnie rozwiń kolumnę rekordów (ikona ⇔)', why: 'JSON zawiera listę obiektów' + (t.headers.some(x => x.includes('.')) ? '; pola zagnieżdżone rozwiń (Table.ExpandRecordColumn) — w aplikacji spłaszczono je do nazw z kropką' : ''), perf: 'niski', io: '' });
  } else if (ext === 'parquet') {
    steps.push({ id: 'Naglowki', m: `Parquet.Document(File.Contents(${path}))`, title: 'Połącz z plikiem Parquet', ui: 'Pobierz dane → Parquet', why: 'Format kolumnowy z typami', perf: 'niski', io: '' });
  } else if (ext === 'xml') {
    steps.push({ id: 'Zrodlo', m: `Xml.Tables(File.Contents(${path}))`, title: 'Połącz z plikiem XML', ui: 'Pobierz dane → XML; w Nawigatorze wybierz powtarzający się element', why: 'Odczyt XML', perf: 'niski', io: '' });
    steps.push({ id: 'Naglowki', m: `Zrodlo{0}[Table]  // dostosuj ścieżkę do elementu z rekordami`, title: 'Wybierz tabelę rekordów', ui: 'Nawigator → element z rekordami; rozwiń kolumny', why: 'Rekordy są w powtarzającym się elemencie', perf: 'niski', io: '' });
  }
  return steps;
}

export function buildPowerQuery(model, tables, sem, files, decisions) {
  const out = [];
  const fileById = new Map(files.map(f => [f.id, f]));
  const params = [{ name: 'FolderDanych', m: '"C:\\\\Dane\\\\PowerBI\\\\" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]', why: 'Ścieżka do folderu z plikami (zmień przy przenoszeniu do SharePoint/Lakehouse)' }];
  for (const tgt of model.targets) {
    if (tgt.kind === 'techniczna') { out.push({ target: tgt.name, steps: [{ title: 'Pusta tabela miar', ui: 'Narzędzia główne → Wprowadź dane → nazwij „_Miary” → Załaduj; po dodaniu miar ukryj kolumnę', why: 'Porządek w modelu: miary w jednym miejscu', perf: 'brak', io: '' }], m: `// Tabela techniczna\nlet\n    Zrodlo = #table(type table [Ukryta = text], {})\nin\n    Zrodlo`, checklist: [] }); continue; }
    if (tgt.kind === 'agregacyjna') { out.push({ target: tgt.name, steps: [{ title: 'Agregacja miesięczna', ui: 'Odwołanie do faktu → Grupuj według (miesiąc + klucze) → sumy miar; w modelu: Zarządzaj agregacjami', why: 'Szybsze zapytania na poziomie miesiąca', perf: 'wysoki (pozytywny)', io: '' }], m: `let\n    Zrodlo = ${mIdent(tgt.sources[0])},\n    Miesiac = Table.AddColumn(Zrodlo, "DataMiesiaca", each Date.StartOfMonth([Data]), type date),\n    Grupowanie = Table.Group(Miesiac, {"DataMiesiaca" /* + klucze wymiarów */}, {{"Wartosc", each List.Sum([Wartosc]), type number}})\nin\n    Grupowanie`, checklist: [] }); continue; }
    if (tgt.kind === 'kalendarz' && tgt.derived) {
      const range = tgt.range && tgt.range.includes('–') ? tgt.range.split(' – ') : null;
      const m = `let\n    DataOd = ${range ? `#date(${range[0].slice(0, 4)}, 1, 1)` : '#date(2020, 1, 1)'},\n    DataDo = ${range ? `#date(${range[1].slice(0, 4)}, 12, 31)` : '#date(2026, 12, 31)'},\n    Daty = List.Dates(DataOd, Duration.Days(DataDo - DataOd) + 1, #duration(1, 0, 0, 0)),\n    Tabela = Table.FromList(Daty, Splitter.SplitByNothing(), type table [Data = date]),\n    Rok = Table.AddColumn(Tabela, "Rok", each Date.Year([Data]), Int64.Type),\n    Kwartal = Table.AddColumn(Rok, "Kwartal", each "Q" & Text.From(Date.QuarterOfYear([Data])), type text),\n    MiesiacNr = Table.AddColumn(Kwartal, "MiesiacNr", each Date.Month([Data]), Int64.Type),\n    Miesiac = Table.AddColumn(MiesiacNr, "Miesiac", each Date.MonthName([Data], "pl-PL"), type text),\n    RokMiesiac = Table.AddColumn(Miesiac, "RokMiesiac", each Date.ToText([Data], "yyyy-MM"), type text),\n    DataMiesiaca = Table.AddColumn(RokMiesiac, "DataMiesiaca", each Date.StartOfMonth([Data]), type date),\n    Tydzien = Table.AddColumn(DataMiesiaca, "TydzienISO", each Date.WeekOfYear([Data], Day.Monday), Int64.Type),\n    DzienTyg = Table.AddColumn(Tydzien, "DzienTygodnia", each Date.DayOfWeekName([Data], "pl-PL"), type text),\n    Roboczy = Table.AddColumn(DzienTyg, "CzyDzienRoboczy", each Date.DayOfWeek([Data], Day.Monday) < 5, type logical)\nin\n    Roboczy`;
      out.push({ target: tgt.name, steps: [
        { title: 'Lista dat', ui: 'Nowe źródło → Puste zapytanie → Edytor zaawansowany; wklej kod', why: `Zakres obejmuje pełne lata z danych (${tgt.range})`, perf: 'niski', io: 'brak → tabela dat' },
        { title: 'Kolumny kalendarza', ui: 'Dodaj kolumnę → Data → Rok / Kwartał / Miesiąc / Nazwa miesiąca', why: 'Atrybuty do filtrowania i sortowania; liczone raz', perf: 'niski', io: '' },
        { title: 'Oznacz jako tabelę dat', ui: 'Widok modelu → zaznacz tabelę → Oznacz jako tabelę dat → kolumna Data; wyłącz Opcje → Automatyczna data/godzina', why: 'Poprawne działanie funkcji Time Intelligence', perf: 'średni (pozytywny)', io: '' },
        { title: 'Sortowanie', ui: 'Kolumna Miesiac → Sortuj według kolumny → MiesiacNr', why: 'Miesiące w kolejności kalendarzowej', perf: 'brak', io: '' }
      ], m, checklist: [] });
      continue;
    }
    if (tgt.derived) {
      if (tgt.kind === 'mapujaca') { out.push({ target: tgt.name, steps: [{ title: 'Tabela mapująca do przygotowania', ui: 'Przygotuj plik/tabelę z parami identyfikatorów (np. SharePoint lub arkusz); Pobierz dane → scal (Merge) z faktem po starym identyfikatorze', why: tgt.purpose, perf: 'średni', io: 'dwa systemy → wspólny klucz' }], m: `// Wymaga danych od właściciela: plik z parami ${tgt.columns.map(c => c.name).join(' ↔ ')}\nlet\n    Zrodlo = Excel.Workbook(File.Contents(FolderDanych & "mapowanie.xlsx"), null, true){[Item="Mapowanie", Kind="Sheet"]}[Data],\n    Naglowki = Table.PromoteHeaders(Zrodlo, [PromoteAllScalars=true]),\n    Typy = Table.TransformColumnTypes(Naglowki, {${tgt.columns.map(c => `{${mStr(c.name)}, type text}`).join(', ')}}),\n    Unikalne = Table.Distinct(Typy)\nin\n    Unikalne`, checklist: [] }); continue; }
      const key = tgt.pk; const rels = model.relationships.filter(r => r.from.table === tgt.name);
      const parts = rels.map(r => `Table.RenameColumns(Table.SelectColumns(${mIdent(r.to.table)}, {${mStr(r.to.column)}}), {{${mStr(r.to.column)}, ${mStr(key)}}}, MissingField.Ignore)`);
      const m = `let\n    Zrodlo = Table.Combine({\n        ${parts.join(',\n        ') || '/* brak relacji */'}\n    }),\n    Oczyszczone = Table.TransformColumns(Zrodlo, {{${mStr(key)}, each if _ = null then null else Text.Upper(Text.Trim(Text.From(_))), type text}}),\n    BezPustych = Table.SelectRows(Oczyszczone, each [${key}] <> null and [${key}] <> ""),\n    Unikalne = Table.Distinct(BezPustych, {${mStr(key)}}),\n    Nieznany = Table.InsertRows(Unikalne, 0, {[${key} = "(NIEZNANY)"]})\nin\n    Nieznany`;
      out.push({ target: tgt.name, steps: [
        { title: 'Dołącz kolumny ze źródeł (Append)', ui: 'Narzędzia główne → Dołącz zapytania jako nowe → wybierz zapytania ' + rels.map(r => r.to.table).join(', ') + ' (po wcześniejszym zostawieniu tylko kolumny ' + key + ')', why: 'Wymiar musi zawierać wartości ze wszystkich tabel, które filtruje', perf: 'niski', io: 'kolumny z faktów → jedna kolumna' },
        { title: 'Standaryzacja tekstu', ui: 'Przekształć → Format → Przytnij, następnie WIELKIE LITERY', why: 'Te same wartości zapisane różnie dawałyby osobne pozycje', perf: 'niski', io: '' },
        { title: 'Usuń duplikaty', ui: 'Narzędzia główne → Usuń wiersze → Usuń duplikaty', why: 'Strona „1” relacji musi być unikalna', perf: 'niski', io: '' },
        { title: 'Rekord „Nieznany”', ui: 'Opcjonalnie: dodaj wiersz (NIEZNANY) dla brakujących kluczy', why: 'Wiersze faktów bez klucza nie znikną w filtrach', perf: 'brak', io: '' },
        { title: 'Ten sam format klucza w faktach', ui: 'W zapytaniach faktów zastosuj Przytnij + WIELKIE LITERY dla kolumny ' + key, why: 'Inaczej relacja nie dopasuje części wierszy', perf: 'niski', io: '' }
      ], m, checklist: [] });
      continue;
    }
    // tabela ze źródła (może być append kilku plików)
    const srcTables = (tgt.appendIds || [tgt.sourceId]).map(id => tables.find(t => t.id === id)).filter(Boolean);
    const t = srcTables[0]; const s = sem[t.id]; const file = fileById.get(t.fileId);
    const steps = sourceSteps(t, file); let prev = steps[steps.length - 1].id;
    const add = (id, m, meta) => { steps.push(Object.assign({ id, m: m.replace(/§/g, prev) }, meta)); prev = id; };
    const isText = file && ['csv', 'txt', 'tsv', 'xml'].includes(file.ext);
    const cols = tgt.columns.filter(c => c.source);
    const drops = cols.filter(c => c.drop && c.dropReason !== 'unpivot');
    if (drops.length) add('UsunieteKolumny', `Table.RemoveColumns(§, ${list(drops.map(c => c.source))}, MissingField.Ignore)`, { title: 'Usuń zbędne kolumny', ui: 'Zaznacz kolumny ' + drops.map(c => c.source).join(', ') + ' → Narzędzia główne → Usuń kolumny', why: drops.map(c => c.source + ': ' + c.dropReason).join('; '), perf: 'średni (pozytywny) — mniej danych w modelu', io: `${t.colCount} → ${t.colCount - drops.length} kolumn` });
    const kept = cols.filter(c => !c.drop || c.dropReason === 'unpivot');
    const prof = (name) => t.columns.find(c => c.name === name);
    const ph = kept.filter(c => prof(c.source) && prof(c.source).placeholders > 0);
    if (ph.length) add('BrakiJakoNull', `Table.TransformColumns(§, {${ph.map(c => `{${mStr(c.source)}, each if _ is text and List.Contains({"N/A", "n/a", "-", "brak", "NULL", "null", "#N/A"}, Text.Trim(_)) then null else _}`).join(', ')}})`, { title: 'Zamień tekstowe braki na null', ui: 'Przekształć → Zamień wartości: „N/A”, „-”, „brak” → null (dla kolumn: ' + ph.map(c => c.source).join(', ') + ')', why: 'Braki zapisane tekstem blokują konwersję typów i zawyżają liczności', perf: 'niski', io: '' });
    const trimCols = kept.filter(c => { const p = prof(c.source); return p && !s.wide.columns.includes(c.source) && (p.detected === 'text' || c.role === 'klucz') && (p.spaces > 0 || p.caseVariantGroups > 0 || c.role === 'klucz'); });
    if (trimCols.length) add('OczyszczonyTekst', `Table.TransformColumns(§, {${trimCols.map(c => { const up = c.role === 'klucz' || (prof(c.source).caseVariantGroups > 0); return `{${mStr(c.source)}, each if _ = null then null else ${up ? 'Text.Upper(' : ''}Text.Clean(Text.Trim(Text.From(_)))${up ? ')' : ''}, type text}`; }).join(', ')}})`, { title: 'Standaryzacja tekstu', ui: 'Zaznacz kolumny → Przekształć → Format → Przytnij / Oczyść' + (trimCols.some(c => c.role === 'klucz') ? '; dla kluczy także WIELKIE LITERY' : ''), why: 'Spacje i różna wielkość liter rozbijają te same wartości i psują relacje', perf: 'niski', io: '' });
    // daty w wielu formatach (źródła tekstowe)
    const dateCols = kept.filter(c => { const p = prof(c.source); return p && (p.detected === 'date' || p.detected === 'datetime') && isText; });
    if (dateCols.length) add('Daty', `Table.TransformColumns(§, {${dateCols.map(c => { const fm = Object.keys(prof(c.source).dateFormats).map(f => DOTNET[f]).filter(Boolean); const tm = prof(c.source).timePart > 0; const chain = fm.map(f => `try ${tm ? 'DateTime' : 'Date'}.FromText(Text.Start(Text.Trim(_), ${f.length}), [Format="${f}"])`).join(' otherwise ') + ' otherwise null'; return `{${mStr(c.source)}, each if _ = null then null else ${chain}, ${tm ? 'type datetime' : 'type date'}}`; }).join(', ')}})`, { title: 'Standaryzacja dat', ui: 'Kolumna → Typ danych → Używanie ustawień regionalnych… → Data, ' + (dateCols.some(c => Object.keys(prof(c.source).dateFormats).length > 1) ? 'a przy mieszanych formatach: Dodaj kolumnę → Kolumna niestandardowa z kodem M' : 'wybierz właściwy format'), why: 'Formaty wykryte: ' + dateCols.map(c => c.source + ' (' + Object.keys(prof(c.source).dateFormats).join(', ') + ')').join('; '), perf: 'niski', io: 'tekst → data' });
    // unpivot
    if (s.wide.columns.length) {
      const idCols = cols.filter(c => !c.drop).map(c => c.source);
      add('Unpivot', `Table.UnpivotOtherColumns(§, ${list(idCols)}, "Okres", "Wartosc")`, { title: 'Anuluj przestawienie kolumn (unpivot)', ui: 'Zaznacz kolumny ' + idCols.join(', ') + ' → Przekształć → Anuluj przestawienie innych kolumn', why: `${s.wide.columns.length} kolumn okresów (${s.wide.columns.slice(0, 4).join(', ')}…) zamienia się w wiersze — model wymaga jednej kolumny wartości i jednej kolumny okresu`, perf: 'średni — liczba wierszy rośnie ' + s.wide.columns.length + '×, ale model jest poprawny', io: `${t.rowCount} wierszy → ${t.rowCount * s.wide.columns.length} wierszy` });
      if (s.wide.kind !== 'lata') {
        const pairs = s.wide.columns.map(n => ({ n, m: MONTH_INDEX(n) }));
        const yearCol = cols.find(c => c.role === 'okres' && /rok|year/i.test(c.source));
        add('MapaMiesiecy', `Table.AddColumn(§, "MiesiacNr", each Record.Field(Record.FromList(${'{' + pairs.map(p => p.m).join(', ') + '}'}, ${list(pairs.map(p => p.n))}), [Okres]), Int64.Type)`, { title: 'Numer miesiąca z nazwy kolumny', ui: 'Dodaj kolumnę → Kolumna warunkowa (Okres = „' + pairs[0].n + '” → ' + pairs[0].m + ' …)', why: 'Nazwy miesięcy trzeba zamienić na liczby, by zbudować datę', perf: 'niski', io: '' });
        add('DataMiesiaca', `Table.AddColumn(§, "DataMiesiaca", each #date(${yearCol ? '[' + yearCol.source + ']' : 'RokDanych /* parametr: rok — do potwierdzenia */'}, [MiesiacNr], 1), type date)`, { title: 'Data pierwszego dnia miesiąca', ui: 'Dodaj kolumnę → Kolumna niestandardowa: #date(Rok, MiesiacNr, 1)', why: 'Klucz relacji do kalendarza dla danych miesięcznych' + (yearCol ? '' : ' — w pliku brak kolumny roku, potrzebny parametr RokDanych'), perf: 'niski', io: '' });
        if (!yearCol && !params.some(p => p.name === 'RokDanych')) params.push({ name: 'RokDanych', m: (decisions.dataYear || new Date().getFullYear()) + ' meta [IsParameterQuery=true, Type="Number", IsParameterQueryRequired=true]', why: 'Rok danych w plikach bez kolumny roku (do potwierdzenia)' });
      }
    }
    // typy
    const anyComma = kept.some(c => { const p = prof(c.source); return p && p.numStyles && p.numStyles.comma; });
    const typed = kept.filter(c => !(s.wide.columns.includes(c.source)) && !(dateCols.includes(c)));
    const typePairs = typed.map(c => `{${mStr(c.source)}, ${M_TYPE[c.type] || 'type text'}}`);
    if (s.wide.columns.length) typePairs.push('{"Wartosc", Currency.Type}');
    add('Typy', `Table.TransformColumnTypes(§, {${typePairs.join(', ')}}, ${mStr(anyComma ? 'pl-PL' : 'en-US')})`, { title: 'Ustaw typy danych', ui: 'Zaznacz kolumnę → Narzędzia główne → Typ danych' + (anyComma ? ' → Używanie ustawień regionalnych → polski (przecinek dziesiętny)' : ''), why: 'Typy z profilu: ' + typed.slice(0, 6).map(c => c.source + '→' + (M_TYPE[c.type] || 'text')).join(', ') + (typed.length > 6 ? '…' : ''), perf: 'średni (pozytywny) — właściwe typy kompresują się lepiej', io: '' });
    const errCols = kept.filter(c => { const p = prof(c.source); return p && p.mismatches > 0 && c.type !== 'text'; });
    if (errCols.length) add('BledyNaNull', `Table.ReplaceErrorValues(§, {${errCols.map(c => `{${mStr(c.source)}, null}`).join(', ')}})`, { title: 'Obsłuż błędy konwersji', ui: 'Kolumna → Zamień błędy → null; równolegle zapytanie kontrolne: Zachowaj wiersze → Zachowaj błędy', why: errCols.map(c => `${c.source}: ${prof(c.source).mismatches} wartości niezgodnych (np. „${prof(c.source).mismatchExamples[0] ? prof(c.source).mismatchExamples[0].example : ''}”)`).join('; '), perf: 'niski', io: '' });
    const timeCols = kept.filter(c => { const p = prof(c.source); return p && p.detected === 'datetime' && p.timePart === 0 && !isText; });
    if (timeCols.length) add('DataBezCzasu', `Table.TransformColumnTypes(§, {${timeCols.map(c => `{${mStr(c.source)}, type date}`).join(', ')}})`, { title: 'Data/godzina → data', ui: 'Typ danych → Data', why: 'Brak części czasowej; relacja z kalendarzem wymaga typu data', perf: 'średni (pozytywny)', io: '' });
    add('BezPustychWierszy', `Table.SelectRows(§, each not List.IsEmpty(List.RemoveMatchingItems(Record.FieldValues(_), {"", null})))`, { title: 'Usuń puste wiersze', ui: 'Narzędzia główne → Usuń wiersze → Usuń puste wiersze', why: t.emptyRowsRemoved ? `${t.emptyRowsRemoved} pustych wierszy wykryto w pliku` : 'zabezpieczenie przed pustymi wierszami w kolejnych dostawach', perf: 'niski', io: '' });
    if (tgt.kind === 'fakt' && t.duplicates.duplicateRows > 0) add('BezDuplikatow', `Table.Distinct(§) /* ${t.duplicates.duplicateRows} pełnych duplikatów — usuń dopiero po potwierdzeniu, że to błąd */`, { title: 'Deduplikacja (do potwierdzenia)', ui: 'Narzędzia główne → Usuń wiersze → Usuń duplikaty (na wszystkich kolumnach)', why: tgt.dedup, perf: 'średni — wymaga przejścia przez całą tabelę', io: `${t.rowCount} → ${t.rowCount - t.duplicates.duplicateRows} wierszy` });
    if (tgt.kind !== 'fakt' && tgt.pkSource) add('UnikalnyKlucz', `Table.Distinct(§, {${mStr(tgt.pkSource)}})`, { title: 'Unikalny klucz wymiaru', ui: 'Zaznacz ' + tgt.pkSource + ' → Usuń wiersze → Usuń duplikaty', why: tgt.dedup, perf: 'niski', io: '' });
    if (tgt.kind !== 'fakt' && !tgt.pkSource && tgt.pk && tgt.pk.includes('+')) { const parts = tgt.grain.combo || []; add('KluczTechniczny', `Table.AddColumn(§, "Klucz", each Text.Combine({${parts.map(p => `Text.From([${p}])`).join(', ')}}, "|"), type text)`, { title: 'Klucz techniczny (złożony)', ui: 'Dodaj kolumnę → Scal kolumny (' + parts.join(', ') + ', separator „|”)', why: 'Wymiar bez pojedynczego klucza — relacja wymaga jednej kolumny', perf: 'niski', io: '' }); }
    for (const cc of tgt.calculated.filter(x => x.where === 'Power Query (kolumna niestandardowa)')) add('Wyliczona_' + cc.name, `Table.AddColumn(§, ${mStr(cc.name)}, each ${cc.expr}, type number)`, { title: 'Kolumna wyliczana: ' + cc.name, ui: 'Dodaj kolumnę → Kolumna niestandardowa', why: cc.why, perf: 'niski', io: '' });
    const ren = kept.filter(c => c.name !== c.source && !s.wide.columns.includes(c.source));
    if (ren.length) add('NazwyStandardowe', `Table.RenameColumns(§, {${ren.map(c => `{${mStr(c.source)}, ${mStr(c.name)}}`).join(', ')}}, MissingField.Ignore)`, { title: 'Nazwy standardowe', ui: 'Kliknij dwukrotnie nagłówek → wpisz nazwę (wg mapowania kolumn)', why: 'Spójne nazwy w całym modelu: ' + ren.slice(0, 5).map(c => c.source + ' → ' + c.name).join(', ') + (ren.length > 5 ? '…' : ''), perf: 'brak', io: '' });
    add('InfoZrodlo', `Table.AddColumn(§, "ZrodloDanych", each ${mStr(srcTables.length > 1 ? 'plik' : t.fileName)}, type text)`, { title: 'Informacja o źródle', ui: 'Dodaj kolumnę → Kolumna niestandardowa', why: 'Audyt pochodzenia danych' + (tgt.kind !== 'fakt' ? ' (w wymiarach można pominąć)' : ''), perf: 'niski — jedna wartość, dobrze się kompresuje', io: '' });
    add('DataZaladowania', `Table.AddColumn(§, "DataZaladowania", each CzasZaladowania, type datetime)`, { title: 'Data załadowania', ui: 'Dodaj kolumnę → Kolumna niestandardowa: DateTime.LocalNow()', why: 'Kontrola świeżości danych w raporcie', perf: 'niski', io: '' });
    // M
    let body = steps.map(st => `    ${mIdent(st.id)} = ${st.m}`);
    let m;
    if (srcTables.length > 1) {
      const fn = steps.slice(0, -2);
      m = `// Kilka plików o tej samej strukturze → funkcja + Table.Combine (Append)\nlet\n    CzasZaladowania = DateTime.LocalNow(),\n    WczytajPlik = (NazwaPliku as text) as table =>\n        let\n${fn.map(st => '            ' + mIdent(st.id) + ' = ' + st.m.replace(mStr(t.fileName), 'NazwaPliku')).join(',\n')}\n        in\n            ${mIdent(fn[fn.length - 1].id)},\n    Pliki = ${list(srcTables.map(x => x.fileName))},\n    Polaczone = Table.Combine(List.Transform(Pliki, each Table.AddColumn(WczytajPlik(_), "ZrodloDanych", (r) => _, type text))),\n    DataZaladowania = Table.AddColumn(Polaczone, "DataZaladowania", each CzasZaladowania, type datetime)\nin\n    DataZaladowania`;
      steps.splice(steps.length - 2, 0, { id: 'Append', title: 'Połącz pliki (Append)', ui: 'Narzędzia główne → Dołącz zapytania → Trzy lub więcej tabel; albo Pobierz dane → Folder → Połącz i przekształć', why: `${srcTables.length} pliki o identycznych kolumnach: ${srcTables.map(x => x.fileName).join(', ')}`, perf: 'niski', io: srcTables.map(x => x.rowCount).join(' + ') + ' wierszy' });
    } else m = `let\n    CzasZaladowania = DateTime.LocalNow(),\n${body.join(',\n')}\nin\n    ${mIdent(prev)}`;
    // lista kontrolna 20 typów transformacji
    const has = (id) => steps.some(st => st.id === id || st.id.startsWith(id));
    const relIn = model.relationships.filter(r => r.to.table === tgt.name);
    const checklist = [
      ['zmiana nazw kolumn', has('NazwyStandardowe'), 'brak różnic względem nazw standardowych'],
      ['ustawienie typów danych', has('Typy'), ''], ['usunięcie pustych wierszy i kolumn', has('BezPustychWierszy') || has('UsunieteKolumny'), ''],
      ['standaryzacja tekstu', has('OczyszczonyTekst'), 'brak kolumn tekstowych wymagających czyszczenia'], ['standaryzacja dat', has('Daty') || has('DataBezCzasu'), isText ? 'brak dat' : 'źródło przechowuje daty z typem'],
      ['zamiana separatorów', anyComma, 'liczby z kropką dziesiętną — kultura en-US'], ['obsługa wartości pustych', has('BrakiJakoNull'), 'brak tekstowych braków'],
      ['usuwanie błędów', has('BledyNaNull'), 'brak błędów konwersji'], ['deduplikacja', has('BezDuplikatow') || has('UnikalnyKlucz'), 'brak duplikatów'],
      ['unpivot', has('Unpivot'), 'układ długi — nie dotyczy'], ['pivot', false, 'brak danych w układzie atrybut–wartość wymagających pivotu'],
      ['merge', false, relIn.length ? 'relacje w modelu zamiast merge (szybsze i bez duplikacji)' : 'nie dotyczy'], ['append', srcTables.length > 1, 'jedno źródło dla tej tabeli'],
      ['grupowanie', false, 'zachowany oryginalny poziom szczegółowości'], ['tworzenie kluczy technicznych', has('KluczTechniczny'), 'klucz naturalny wystarcza'],
      ['mapowanie słowników', model.targets.some(x => x.kind === 'mapujaca'), 'brak potrzeby mapowania identyfikatorów'], ['tworzenie tabel wymiarów', tgt.kind !== 'fakt', 'tabela faktów'],
      ['tworzenie tabel faktów', tgt.kind === 'fakt', 'tabela wymiaru'], ['obsługa danych historycznych', true, tgt.history], ['informacja o źródle i dacie załadowania', true, '']
    ].map(([name, applied, note]) => ({ name, applied: !!applied, note: applied ? (name === 'obsługa danych historycznych' ? note : 'zastosowano') : note }));
    out.push({ target: tgt.name, steps, m, checklist, input: srcTables.map(x => `${x.fileName}: ${x.rowCount} wierszy × ${x.colCount} kolumn`).join('; '), output: `${tgt.name}: ${tgt.columns.filter(c => !c.drop).length} kolumn` });
  }
  return { queries: out, params, notes: ['Źródła plikowe nie obsługują query folding — wszystkie kroki wykonuje silnik Power Query. Przy dużych plikach przenieś staging do Dataflow Gen2 / Lakehouse.', 'Zapytania pośrednie (staging) oznacz „Wyłącz ładowanie”, by nie trafiały do modelu.', 'Zapytania wymiarów wywiedzionych odwołują się do zapytań faktów — zachowaj kolejność odświeżania lub użyj zapytań staging.'] };
}
