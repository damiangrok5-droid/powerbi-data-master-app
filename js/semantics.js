// Analiza znaczenia kolumn i tabel: pojęcia biznesowe, role tabel (fakt/wymiar/kalendarz/słownik/pomost), podtyp biznesowy.
import { tokens, pascal } from './util.js';

export const ENTITIES = {
  klient: { label: 'Klient', words: ['customer', 'customers', 'client', 'clients', 'klient', 'klienci', 'klienta', 'kontrahent', 'kontrahenci', 'account', 'accounts', 'hcp', 'odbiorca', 'nabywca', 'buyer', 'cust', 'payer', 'platnik'] },
  produkt: { label: 'Produkt', words: ['product', 'products', 'produkt', 'produkty', 'produktu', 'sku', 'item', 'items', 'towar', 'towary', 'material', 'indeks', 'artykul', 'article', 'ean'] },
  uzytkownik: { label: 'Użytkownik', words: ['user', 'users', 'uzytkownik', 'uzytkownicy', 'rep', 'reps', 'przedstawiciel', 'przedstawiciele', 'pracownik', 'pracownicy', 'employee', 'employees', 'salesperson', 'handlowiec', 'agent', 'owner', 'opiekun', 'login', 'mr'] },
  dostawca: { label: 'Dostawca', words: ['supplier', 'suppliers', 'vendor', 'vendors', 'dostawca', 'dostawcy'] },
  region: { label: 'Region', words: ['region', 'regiony', 'regions', 'wojewodztwo', 'territory', 'obszar', 'area', 'rejon', 'strefa', 'zone'] },
  lokalizacja: { label: 'Lokalizacja', words: ['city', 'miasto', 'location', 'lokalizacja', 'lokalizacje', 'kraj', 'country', 'sklep', 'sklepy', 'store', 'stores', 'branch', 'oddzial', 'placowka', 'site', 'magazyn', 'warehouse'] },
  jednostka: { label: 'Jednostka', words: ['dzial', 'dzialy', 'department', 'dept', 'mpk', 'costcenter', 'centrum', 'unit', 'jednostka', 'division', 'pion', 'team', 'zespol', 'org'] },
  kategoria: { label: 'Kategoria', words: ['category', 'kategoria', 'kategorie', 'group', 'grupa', 'linia', 'rodzina', 'family', 'klasa'] },
  segment: { label: 'Segment', words: ['segment', 'segmenty', 'segmentacja'] },
  marka: { label: 'Marka', words: ['brand', 'brands', 'marka', 'marki'] },
  kanal: { label: 'Kanał', words: ['channel', 'kanal', 'kanaly'] },
  dokument: { label: 'Dokument', words: ['document', 'dokument', 'dokumentu', 'invoice', 'faktura', 'faktury', 'order', 'orders', 'zamowienie', 'zamowienia', 'transaction', 'transakcja', 'transakcje', 'receipt', 'paragon', 'doc'] },
  wizyta: { label: 'Wizyta', words: ['visit', 'visits', 'wizyta', 'wizyty', 'call', 'calls', 'spotkanie', 'meeting'] },
  waluta: { label: 'Waluta', words: ['currency', 'waluta', 'curr'] },
  kampania: { label: 'Kampania', words: ['campaign', 'kampania', 'promo', 'promocja'] }
};
const ATTR = {
  id: ['id', 'kod', 'code', 'nr', 'no', 'numer', 'number', 'key', 'klucz', 'symbol', 'identyfikator', 'ident', 'num'],
  nazwa: ['name', 'nazwa', 'description', 'opis', 'desc', 'label', 'title', 'tytul'],
  data: ['date', 'data', 'dt', 'day', 'dzien', 'timestamp', 'czas', 'created', 'modified', 'datetime'],
  miesiac: ['month', 'miesiac', 'okres', 'period', 'mies', 'mc'],
  rok: ['year', 'rok', 'fy'],
  kwartal: ['quarter', 'kwartal'],
  cena: ['price', 'cena', 'rate', 'stawka'],
  wartosc: ['amount', 'value', 'wartosc', 'kwota', 'revenue', 'sales', 'sprzedaz', 'przychod', 'obrot', 'turnover', 'total', 'suma'],
  ilosc: ['qty', 'quantity', 'ilosc', 'szt', 'units', 'sztuki', 'volume', 'wolumen'],
  koszt: ['cost', 'koszt', 'koszty', 'expense', 'wydatek'],
  plan: ['budget', 'budzet', 'plan', 'target', 'cel', 'forecast', 'prognoza', 'goal', 'quota'],
  czas_trwania: ['duration', 'minutes', 'minuty', 'hours', 'godziny', 'durationmin'],
  status: ['status', 'stan', 'state', 'flag', 'aktywny', 'active'],
  email: ['email', 'mail'], telefon: ['phone', 'telefon', 'tel', 'mobile'], opis: ['uwagi', 'komentarz', 'comment', 'comments', 'notes', 'notatka', 'remarks']
};
const MONTH_WORDS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paz', 'lis', 'gru', 'jan', 'feb', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec', 'styczen', 'luty', 'marzec', 'kwiecien', 'czerwiec', 'lipiec', 'sierpien', 'wrzesien', 'pazdziernik', 'listopad', 'grudzien', 'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export const MONTH_INDEX = (name) => {
  const t = tokens(name).join('');
  const pl = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paz', 'lis', 'gru'], en = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  let m = /^(?:m|mc)?(\d{1,2})$/.exec(t); if (m && +m[1] >= 1 && +m[1] <= 12) return +m[1];
  m = /^(\d{4})[-_ .]?(\d{2})$/.exec(String(name).trim()); if (m && +m[2] >= 1 && +m[2] <= 12) return +m[2];
  for (let i = 0; i < 12; i++) if (t.startsWith(pl[i]) || t.startsWith(en[i])) return i + 1;
  return null;
};
function hasAny(toks, words) { return toks.some(t => words.includes(t)); }

export function columnConcept(col, table) {
  const toks = tokens(col.name);
  let entity = null;
  for (const [k, e] of Object.entries(ENTITIES)) if (hasAny(toks, e.words)) { entity = k; break; }
  let attr = null;
  for (const [k, w] of Object.entries(ATTR)) if (hasAny(toks, w)) { attr = k; break; }
  if (!attr && toks.some(t => /^(id|kod|nr)$/.test(t) || /id$/.test(t) && t.length <= 12)) attr = 'id';
  if (entity === 'produkt' && toks.includes('sku')) attr = attr || 'id';
  const numeric = col.detected === 'int' || col.detected === 'dec';
  const isDate = col.detected === 'date' || col.detected === 'datetime';
  const yearLike = numeric && col.numMin >= 1900 && col.numMax <= 2100 && Number.isInteger(col.numMin);
  let role = 'atrybut', conf = 0.5; const reasons = [];
  if (col.nonNull === 0) { role = 'pusta'; conf = 0.95; reasons.push('kolumna nie zawiera wartości'); }
  else if (isDate) { role = 'data'; conf = 0.95; reasons.push('wartości rozpoznane jako daty'); }
  else if (attr === 'rok' || (yearLike && attr !== 'wartosc')) { role = 'okres'; conf = attr === 'rok' ? 0.9 : 0.6; reasons.push('rok/okres'); }
  else if (attr === 'miesiac' || attr === 'kwartal') { role = 'okres'; conf = 0.85; reasons.push('nazwa wskazuje okres'); }
  else if (attr === 'id' || (entity && !attr && col.detected !== 'dec' && col.uniquePct > 0.9)) { role = 'klucz'; conf = attr === 'id' ? 0.9 : 0.65; reasons.push(attr === 'id' ? 'nazwa wskazuje identyfikator' : 'nazwa wskazuje encję, wysoka unikalność'); }
  else if (numeric && col.leadingZero > 0) { role = 'klucz'; conf = 0.7; reasons.push('liczby z zerami wiodącymi — kod, nie miara'); }
  else if (numeric && ['wartosc', 'ilosc', 'koszt', 'plan', 'cena', 'czas_trwania'].includes(attr)) { role = 'miara'; conf = 0.9; reasons.push('liczbowa, nazwa wskazuje miarę'); }
  else if (numeric && col.isUnique && col.detected === 'int' && col.rows > 20 && (col.numMax - col.numMin + 1) <= col.distinct * 1.5) { role = 'klucz'; conf = 0.6; reasons.push('liczby całkowite, wszystkie unikalne — prawdopodobnie identyfikator'); }
  else if (numeric && col.detected === 'dec') { role = 'miara'; conf = 0.7; reasons.push('liczba dziesiętna bez wskazówki w nazwie'); }
  else if (numeric && col.distinct <= 12 && col.rows > 50) { role = 'atrybut'; conf = 0.45; reasons.push('mało różnych liczb całkowitych — może to być kod/kategoria albo miara'); }
  else if (numeric) { role = 'miara'; conf = 0.55; reasons.push('liczba całkowita bez wskazówki w nazwie'); }
  else if (col.detected === 'bool' || attr === 'status') { role = 'flaga'; conf = 0.8; reasons.push('wartości logiczne/status'); }
  else if (attr === 'opis' || col.lenAvg > 60) { role = 'opis'; conf = 0.8; reasons.push('długi tekst opisowy'); }
  else if (entity && attr === 'nazwa') { role = 'atrybut'; conf = 0.85; reasons.push('nazwa encji'); }
  else if (entity) { role = 'atrybut'; conf = 0.7; reasons.push('atrybut encji ' + ENTITIES[entity].label); }
  else if (col.detected === 'text' && col.uniquePct > 0.95 && col.rows > 20) { role = 'klucz'; conf = 0.5; reasons.push('tekst prawie w pełni unikalny — może być identyfikatorem lub nazwą'); }
  else { role = 'atrybut'; conf = 0.5; reasons.push('tekst opisowy bez jednoznacznej nazwy'); }
  if (col.pii && col.pii.length) reasons.push('dane osobowe: ' + col.pii.map(p => p.kind).join(', '));
  // nazwa standardowa
  let std;
  if (entity && role === 'klucz') std = stdLabel(entity) + 'ID';
  else if (entity && attr === 'nazwa') std = stdLabel(entity) + 'Nazwa';
  else if (entity && !attr) std = stdLabel(entity);
  else if (role === 'data') std = toks.length <= 1 ? 'Data' : pascal(col.name);
  else if (attr && !entity && ['wartosc', 'ilosc', 'koszt', 'cena', 'rok', 'miesiac', 'email', 'telefon'].includes(attr)) std = ({ wartosc: 'Wartosc', ilosc: 'Ilosc', koszt: 'Koszt', cena: 'Cena', rok: 'Rok', miesiac: 'Miesiac', email: 'Email', telefon: 'Telefon' })[attr] + (toks.length > 1 ? pascal(toks.filter(t => !ATTR[attr].includes(t)).join(' ')) : '');
  else std = pascal(col.name) || col.name;
  return { entity, attr, role, conf, reasons, std, ambiguous: conf < 0.6 };
}
export function stdLabel(entity) { return { segment: 'Segment', marka: 'Marka', klient: 'Klient', produkt: 'Produkt', uzytkownik: 'Uzytkownik', dostawca: 'Dostawca', region: 'Region', lokalizacja: 'Lokalizacja', jednostka: 'Jednostka', kategoria: 'Kategoria', kanal: 'Kanal', dokument: 'Dokument', wizyta: 'Wizyta', waluta: 'Waluta', kampania: 'Kampania' }[entity] || pascal(entity); }

const SUBTYPES = [
  ['sprzedaż', ['sprzedaz', 'sales', 'sale', 'revenue', 'przychody', 'obroty']],
  ['transakcje', ['transakcje', 'transactions', 'transaction', 'orders', 'zamowienia', 'faktury', 'invoices', 'pozycje', 'lines', 'paragony']],
  ['budżet', ['budzet', 'budget', 'budgets']], ['plan', ['plan', 'plany', 'planning']], ['prognoza', ['forecast', 'prognoza', 'prognozy']],
  ['cele', ['target', 'targets', 'cel', 'cele', 'goals', 'quota']], ['wizyty', ['wizyty', 'visits', 'visit', 'calls', 'spotkania']],
  ['koszty', ['koszty', 'costs', 'expenses', 'wydatki']], ['klienci', ['klienci', 'customers', 'clients', 'kontrahenci', 'accounts', 'hcp']],
  ['użytkownicy', ['users', 'uzytkownicy', 'pracownicy', 'employees', 'reps', 'przedstawiciele', 'handlowcy']],
  ['produkty', ['produkty', 'products', 'towary', 'items', 'sku', 'materialy', 'asortyment']], ['dostawcy', ['dostawcy', 'suppliers', 'vendors']],
  ['jednostki organizacyjne', ['dzialy', 'departments', 'mpk', 'jednostki', 'org', 'struktura', 'units', 'teams', 'zespoly']],
  ['lokalizacje', ['lokalizacje', 'locations', 'regiony', 'regions', 'sklepy', 'stores', 'oddzialy', 'branches', 'miasta', 'magazyny']],
  ['kalendarz', ['kalendarz', 'calendar', 'dates', 'daty']], ['słownik', ['slownik', 'dict', 'dictionary', 'lookup', 'ref', 'reference', 'mapa', 'mapping', 'mapowanie', 'xref', 'kody', 'codes']]
];
export const ROLE_LABEL = { fakt: 'Fakt', wymiar: 'Wymiar', kalendarz: 'Kalendarz', slownik: 'Słownik / referencja', pomost: 'Pomost (bridge)', mapujaca: 'Mapująca' };

export function analyzeTable(t) {
  const concepts = t.columns.map(c => columnConcept(c, t));
  const nameToks = tokens(t.fileName.replace(/\.[^.]+$/, '') + ' ' + (t.multiSheet ? t.sheet : ''));
  const measures = concepts.filter(c => c.role === 'miara').length;
  const keys = concepts.filter(c => c.role === 'klucz').length;
  const dates = concepts.filter(c => c.role === 'data' || c.role === 'okres').length;
  const attrs = concepts.filter(c => c.role === 'atrybut').length;
  const uniqueKeyCol = t.columns.find((c, i) => c.isUnique && c.nullCount === 0 && concepts[i].role === 'klucz') || t.columns.find((c, i) => c.uniquePct > 0.97 && c.nullCount === 0 && concepts[i].role === 'klucz');
  const wide = detectWide(t);
  concepts.forEach((k, i) => { if (wide.columns.includes(t.columns[i].name)) { k.role = 'miara'; k.attr = 'wartosc'; k.conf = 0.8; k.ambiguous = false; k.reasons = ['kolumna okresu w układzie szerokim — wartości do unpivot']; } });
  let subtype = null; for (const [st, words] of SUBTYPES) if (hasAny(nameToks, words)) { subtype = st; break; }
  const sc = { fakt: 0, wymiar: 0, kalendarz: 0, slownik: 0, pomost: 0, mapujaca: 0 }; const why = { fakt: [], wymiar: [], kalendarz: [], slownik: [], pomost: [], mapujaca: [] };
  const add = (r, v, txt) => { sc[r] += v; why[r].push(txt); };
  if (measures) add('fakt', 0.35, `${measures} kolumn(y) liczbowych o charakterze miar`);
  if (wide.columns.length >= 3) add('fakt', 0.3, `układ szeroki: ${wide.columns.length} kolumn okresów`);
  if (dates) add('fakt', 0.2, 'zawiera datę/okres');
  if (keys >= 2) add('fakt', 0.2, `${keys} kolumn(y) kluczy — możliwe odwołania do wymiarów`);
  if (['sprzedaż', 'transakcje', 'budżet', 'plan', 'prognoza', 'cele', 'wizyty', 'koszty'].includes(subtype)) add('fakt', 0.3, `nazwa wskazuje: ${subtype}`);
  if (uniqueKeyCol) add('wymiar', 0.35, `unikalny klucz: ${uniqueKeyCol.name}`);
  if (attrs >= 1) add('wymiar', 0.15, `${attrs} atrybut(y) opisowe`);
  if (measures <= 1) add('wymiar', 0.1, 'brak lub mało miar');
  if (['klienci', 'użytkownicy', 'produkty', 'dostawcy', 'jednostki organizacyjne', 'lokalizacje'].includes(subtype)) add('wymiar', 0.35, `nazwa wskazuje: ${subtype}`);
  const dateUnique = t.columns.find((c, i) => concepts[i].role === 'data' && c.isUnique);
  if (dateUnique) add('kalendarz', 0.5, `unikalna kolumna daty: ${dateUnique.name}`);
  if (concepts.filter(c => c.role === 'okres').length >= 2 && dateUnique) add('kalendarz', 0.3, 'kolumny rok/miesiąc');
  if (subtype === 'kalendarz') add('kalendarz', 0.4, 'nazwa wskazuje kalendarz');
  if (t.colCount <= 3 && t.rowCount <= 1000 && keys >= 1) add('slownik', 0.4, 'mała tabela kod–opis');
  if (subtype === 'słownik') add('slownik', 0.4, 'nazwa wskazuje słownik/referencję');
  if (keys === 2 && measures === 0 && t.colCount <= 4 && t.grain.combos.some(cb => cb.length === 2)) add('pomost', 0.55, 'dwa klucze unikalne łącznie, brak miar');
  if (/(map|mapping|mapowanie|xref|crosswalk)/.test(nameToks.join(' ')) && keys >= 2) add('mapujaca', 0.7, 'nazwa wskazuje mapowanie identyfikatorów');
  if (t.rowCount > 5000) add('fakt', 0.05, 'duża liczba wierszy');
  const ranked = Object.entries(sc).sort((a, b) => b[1] - a[1]);
  const [role, top] = ranked[0]; const second = ranked[1][1];
  const confidence = Math.max(0.2, Math.min(0.97, 0.45 + (top - second) * 0.7 + Math.min(top, 1) * 0.15));
  if (!subtype) {
    if (role === 'fakt') { const plan = t.columns.some((c, i) => concepts[i].attr === 'plan'); const visit = concepts.some(c => c.entity === 'wizyta'); const cost = concepts.some(c => c.attr === 'koszt'); subtype = plan ? 'budżet' : visit ? 'wizyty' : cost ? 'koszty' : 'transakcje'; }
    else if (role === 'wymiar' && uniqueKeyCol) { const e = concepts[t.columns.indexOf(uniqueKeyCol)].entity; subtype = ({ klient: 'klienci', produkt: 'produkty', uzytkownik: 'użytkownicy', dostawca: 'dostawcy', jednostka: 'jednostki organizacyjne', region: 'lokalizacje', lokalizacja: 'lokalizacje' })[e] || 'dane referencyjne'; }
    else subtype = role === 'kalendarz' ? 'kalendarz' : 'dane referencyjne';
  }
  const pkCol = uniqueKeyCol ? uniqueKeyCol.name : null;
  let entity = pkCol ? concepts[t.columns.findIndex(c => c.name === pkCol)].entity : null;
  if (!entity && (role === 'wymiar' || role === 'slownik')) { const e = Object.entries(ENTITIES).find(([k, v]) => hasAny(nameToks, v.words)); if (e) entity = e[0]; }
  if (entity && role !== 'fakt') concepts.forEach(k => { if (!k.entity && k.attr === 'nazwa') { k.std = stdLabel(entity) + 'Nazwa'; k.entity = entity; } });
  return { concepts, role, roleConfidence: confidence, roleReasons: why[role], roleScores: sc, subtype, pkCol, entity, wide, measures, keys, dates };
}

export function detectWide(t) {
  const cols = t.columns.filter(c => (c.detected === 'int' || c.detected === 'dec' || c.nonNull === 0) && (MONTH_INDEX(c.name) || /^(19|20)\d{2}$/.test(String(c.name).trim()) || /^q[1-4]$/i.test(String(c.name).trim())));
  const kind = cols.length && cols.every(c => MONTH_INDEX(c.name)) ? 'miesiące' : cols.length && cols.every(c => /^(19|20)\d{2}$/.test(String(c.name).trim())) ? 'lata' : 'okresy';
  return { columns: cols.length >= 3 ? cols.map(c => c.name) : [], kind };
}
