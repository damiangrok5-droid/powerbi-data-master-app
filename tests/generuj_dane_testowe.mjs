// Uruchom z katalogu głównego repozytorium: node tests/generuj_dane_testowe.mjs (wymaga: npm i xlsx hyparquet-writer)
import fs from 'fs'; fs.mkdirSync('tests/dane', { recursive: true }); import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const XLSX = require('xlsx'); import { parquetWriteBuffer } from 'hyparquet-writer';
let s = 7; const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; const pick = a => a[Math.floor(r() * a.length)];
const sklepy = Array.from({ length: 12 }, (_, i) => ['S' + String(i + 1).padStart(2, '0'), 'Sklep ' + (i + 1), pick(['Kraków', 'Łódź', 'Gdańsk', 'Poznań']), pick(['małopolskie', 'łódzkie', 'pomorskie', 'wielkopolskie'])]);
const towary = Array.from({ length: 40 }, (_, i) => ({ KodTowaru: 'T' + (100 + i), Nazwa: 'Towar ' + (i + 1), Grupa: pick(['Napoje', 'Pieczywo', 'Nabiał', 'Słodycze']) }));
const lines = ['IdZamowienia;DataZamowienia;IdSklepu;KodTowaru;Ilosc;Kwota'];
for (let i = 1; i <= 3000; i++) { const d = new Date(2026, 0, 1 + Math.floor(r() * 300)); lines.push(['Z' + i, d.toISOString().slice(0, 10), sklepy[Math.floor(r() * 12)][0], towary[Math.floor(r() * 40)].KodTowaru, 1 + Math.floor(r() * 9), (r() * 500).toFixed(2).replace('.', ',')].join(';')); }
// cp1250 encode (Polish letters only appear in header? add a text col) 
const enc = (str) => { const m = { 'ą': 0xb9, 'ć': 0xe6, 'ę': 0xea, 'ł': 0xb3, 'ń': 0xf1, 'ó': 0xf3, 'ś': 0x9c, 'ź': 0x9f, 'ż': 0xbf, 'Ł': 0xa3, 'Ś': 0x8c, 'Ż': 0xaf }; return Buffer.from([...str].map(c => m[c] ?? c.charCodeAt(0))); };
lines[0] += ';Uwagi'; for (let i = 1; i < lines.length; i++) lines[i] += ';' + (i % 50 === 0 ? 'dostawa późna' : '');
fs.writeFileSync('tests/dane/zamowienia.csv', enc(lines.join('\r\n')));
const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['IdSklepu', 'NazwaSklepu', 'Miasto', 'Województwo'], ...sklepy]), 'Sklepy'); XLSX.writeFile(wb, 'tests/dane/sklepy.xlsx');
fs.writeFileSync('tests/dane/towary.json', JSON.stringify({ towary }, null, 1));
fs.writeFileSync('tests/dane/kursy.txt', 'Data\tWaluta\tKurs\n' + Array.from({ length: 60 }, (_, i) => `2026-01-${String(1 + i % 28).padStart(2, '0')}\t${i < 30 ? 'EUR' : 'USD'}\t${(4 + r()).toFixed(4)}`).join('\n'));
fs.writeFileSync('tests/dane/pracownicy.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<pracownicy>' + Array.from({ length: 30 }, (_, i) => `<pracownik><IdPracownika>P${i + 1}</IdPracownika><IdSklepu>${sklepy[i % 12][0]}</IdSklepu><Stanowisko>${pick(['kasjer', 'kierownik', 'magazynier'])}</Stanowisko></pracownik>`).join('') + '</pracownicy>');
const n = 500; fs.writeFileSync('tests/dane/dostawy.parquet', Buffer.from(parquetWriteBuffer({ columnData: [
  { name: 'IdDostawy', data: Array.from({ length: n }, (_, i) => 'D' + (i + 1)) },
  { name: 'DataDostawy', data: Array.from({ length: n }, () => new Date(Date.UTC(2026, 0, 1 + Math.floor(r() * 300)))), type: 'TIMESTAMP' },
  { name: 'KodTowaru', data: Array.from({ length: n }, () => towary[Math.floor(r() * 40)].KodTowaru) },
  { name: 'Ilosc', data: Array.from({ length: n }, () => 10 + Math.floor(r() * 90)), type: 'INT32' }] })));
const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet([['Grupa', 'Opiekun'], ['Napoje', 'A'], ['Pieczywo', 'B'], ['Nabiał', 'C'], ['Słodycze', 'D']]), 'Grupy'); XLSX.writeFile(wb2, 'tests/dane/grupy.xls', { bookType: 'biff8' });
console.log(fs.readdirSync('tests/dane'));
