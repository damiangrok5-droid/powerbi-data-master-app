// Generator DANYCH DEMONSTRACYJNYCH (syntetycznych). Pliki przechodzą przez ten sam import i analizę co dane użytkownika.
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const CP1250 = { 'ą': 0xB9, 'ć': 0xE6, 'ę': 0xEA, 'ł': 0xB3, 'ń': 0xF1, 'ó': 0xF3, 'ś': 0x9C, 'ź': 0x9F, 'ż': 0xBF, 'Ą': 0xA5, 'Ć': 0xC6, 'Ę': 0xCA, 'Ł': 0xA3, 'Ń': 0xD1, 'Ó': 0xD3, 'Ś': 0x8C, 'Ź': 0x8F, 'Ż': 0xAF };
function encode1250(s) { const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const ch = s[i]; out[i] = CP1250[ch] || (ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 63); } return out.buffer; }
const utf8 = (s) => new TextEncoder().encode(s).buffer;
const pad = (n, w) => String(n).padStart(w, '0');
const REGIONS = ['Mazowieckie', 'Małopolskie', 'Śląskie', 'Wielkopolskie', 'Pomorskie', 'Dolnośląskie', 'Łódzkie', 'Lubelskie'];
const CITIES = { 'Mazowieckie': 'Warszawa', 'Małopolskie': 'Kraków', 'Śląskie': 'Katowice', 'Wielkopolskie': 'Poznań', 'Pomorskie': 'Gdańsk', 'Dolnośląskie': 'Wrocław', 'Łódzkie': 'Łódź', 'Lubelskie': 'Lublin' };
const CATS = ['Napoje', 'Przekąski', 'Nabiał', 'Pieczywo', 'Chemia', 'Kosmetyki'];
const MONTHS = ['Sty', 'Lut', 'Mar', 'Kwi', 'Maj', 'Cze', 'Lip', 'Sie', 'Wrz', 'Paź', 'Lis', 'Gru'];

export function buildDemoFiles(XLSX) {
  const r = rng(20251);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const nCust = 300, nProd = 60;
  const products = []; for (let i = 1; i <= nProd; i++) { const cat = CATS[(i - 1) % CATS.length]; products.push({ sku: 'P' + pad(i, 3), nazwa: `${cat} — produkt ${pad(i, 3)}`, kategoria: cat, marka: 'Marka ' + String.fromCharCode(65 + (i % 7)), cena_katalogowa: Math.round((3 + r() * 60) * 100) / 100, aktywny: r() > 0.1 }); }
  const customers = []; for (let i = 1; i <= nCust; i++) { const reg = REGIONS[i % REGIONS.length]; customers.push({ id: 'K' + pad(i, 4), reg, seg: pick(['Detal', 'Hurt', 'Sieć', 'HoReCa']) }); }
  // sprzedaż — dwa pliki o tej samej strukturze (append)
  const salesFile = (year, n, startDoc, withDup) => {
    const lines = ['NrDokumentu;Pozycja;DataSprzedazy;KlientID;KodProduktu;Ilosc;CenaNetto;WartoscNetto;Region;Przedstawiciel;Waluta;Uwagi'];
    let doc = startDoc; const rows = [];
    while (rows.length < n) {
      doc++; const c = pick(customers); const m = 1 + Math.floor(r() * 12), d = 1 + Math.floor(r() * 28);
      const dateIso = `${year}-${pad(m, 2)}-${pad(d, 2)}`; const date = r() < 0.03 ? `${pad(d, 2)}.${pad(m, 2)}.${year}` : dateIso;
      const lines_ = 1 + Math.floor(r() * 3);
      for (let p = 1; p <= lines_; p++) {
        const pr = pick(products); const q = 1 + Math.floor(r() * 24); const price = Math.round(pr.cena_katalogowa * (0.85 + r() * 0.2) * 100) / 100;
        let kid = c.id; if (r() < 0.01) kid = kid + ' '; if (r() < 0.002) kid = 'K0999';
        const reg = r() < 0.02 ? c.reg.toUpperCase() : c.reg;
        const val = (Math.round(q * price * 100) / 100).toFixed(2).replace('.', ',');
        rows.push([`FV/${year}/${pad(doc, 5)}`, p, date, kid, pr.sku, q, price.toFixed(2).replace('.', ','), val, reg, 'PH-' + pad(1 + (c.id.charCodeAt(4) % 12), 2), 'PLN', r() < 0.04 ? pick(['zwrot częściowy', 'rabat dodatkowy', 'dostawa ekspresowa']) : ''].join(';'));
      }
    }
    if (withDup) for (let k = 0; k < 5; k++) rows.push(rows[100 + k * 37]);
    return encode1250(lines.concat(rows).join('\r\n') + '\r\n');
  };
  const files = [];
  files.push({ name: 'sprzedaz_2025.csv', buffer: salesFile(2025, 6000, 0, true), source: 'ERP — sprzedaż', options: { encoding: 'auto', separator: 'auto', headerRow: 1, decimal: 'auto', dateFormat: 'auto' } });
  files.push({ name: 'sprzedaz_2024.csv', buffer: salesFile(2024, 4000, 0, false), source: 'ERP — sprzedaż', options: { encoding: 'auto', separator: 'auto', headerRow: 1, decimal: 'auto', dateFormat: 'auto' } });
  // klienci.xlsx
  const custRows = [['Customer_ID', 'Nazwa', 'Miasto', 'Region', 'Segment', 'Email', 'Telefon', 'DataRejestracji']];
  for (const c of customers) custRows.push([c.id, 'Klient ' + c.id.slice(1), CITIES[c.reg], c.reg, c.seg, `kontakt${c.id.slice(1)}@example.com`, `+48 5${pad(Math.floor(r() * 100), 2)} ${pad(Math.floor(r() * 1000), 3)} ${pad(Math.floor(r() * 1000), 3)}`, new Date(2018 + Math.floor(r() * 7), Math.floor(r() * 12), 1 + Math.floor(r() * 28))]);
  for (const k of [5, 77, 150]) { const c = customers[k]; custRows.push([c.id, 'Klient ' + c.id.slice(1), CITIES[c.reg], c.reg, 'Sieć', `kontakt${c.id.slice(1)}@example.com`, '', new Date(2024, 5, 1)]); }
  const wb1 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb1, XLSX.utils.aoa_to_sheet(custRows, { cellDates: true }), 'Klienci');
  XLSX.utils.book_append_sheet(wb1, XLSX.utils.aoa_to_sheet([['Opis'], ['Eksport z CRM — dane demonstracyjne'], ['Wygenerowano syntetycznie']]), 'Info');
  files.push({ name: 'klienci.xlsx', buffer: XLSX.write(wb1, { type: 'array', bookType: 'xlsx' }), source: 'CRM', options: { encoding: 'auto', headerRow: 1, decimal: 'auto', dateFormat: 'auto', sheets: ['Klienci'] } });
  // produkty.json
  files.push({ name: 'produkty.json', buffer: utf8(JSON.stringify({ meta: { system: 'PIM', uwaga: 'dane demonstracyjne' }, produkty: products }, null, 1)), source: 'PIM — produkty', options: { encoding: 'auto' } });
  // budżet — układ szeroki, nagłówek w 3. wierszu, brak kolumny roku
  const bud = [['Budżet sprzedaży netto (PLN) — dane demonstracyjne'], [], ['Region', 'Kategoria'].concat(MONTHS)];
  for (const reg of REGIONS) for (const cat of CATS) bud.push([reg, cat].concat(MONTHS.map(() => Math.round(8000 + r() * 22000))));
  const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet(bud), 'Budzet');
  files.push({ name: 'budzet_2025.xlsx', buffer: XLSX.write(wb2, { type: 'array', bookType: 'xlsx' }), source: 'Controlling', options: { encoding: 'auto', headerRow: 3, headerRows: { Budzet: 3 }, decimal: 'auto', dateFormat: 'auto', sheets: ['Budzet'] } });
  // wizyty.csv
  const wl = ['VisitID,Data,Przedstawiciel,ClientCode,CzasMin,Kanal,Notatka'];
  for (let i = 1; i <= 2500; i++) { const c = pick(customers); const m = 1 + Math.floor(r() * 12), d = 1 + Math.floor(r() * 28); const code = r() < 0.05 ? c.id.toLowerCase() : c.id; wl.push([`W${pad(i, 5)}`, `${pad(d, 2)}.${pad(m, 2)}.2025`, 'PH-' + pad(1 + Math.floor(r() * 12), 2), code, r() < 0.03 ? '' : (15 + Math.floor(r() * 60)), pick(['Osobista', 'Zdalna', 'Telefon']), r() < 0.3 ? '"Omówiono ofertę, kolejny kontakt za ' + (1 + Math.floor(r() * 4)) + ' tyg."' : ''].join(',')); }
  files.push({ name: 'wizyty.csv', buffer: utf8(wl.join('\n')), source: 'CRM — wizyty', options: { encoding: 'auto', separator: 'auto', headerRow: 1, decimal: 'auto', dateFormat: 'auto' } });
  return files;
}
