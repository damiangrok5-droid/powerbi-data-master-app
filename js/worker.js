/* Power BI Data Master — Web Worker: parsowanie plików, profilowanie kolumn, analiza grain i nakładania wartości.
   Wszystko działa lokalnie w przeglądarce. Brak połączeń sieciowych. */
'use strict';
importScripts('../vendor/xlsx.full.min.js');
try { importScripts('../vendor/hyparquet.bundle.min.js'); } catch (e) { /* Parquet niedostępny */ }

const FILES = new Map();       // fileId -> {name, ext, buffer}
const LIMITS = { distinctCap: 200000, grainRows: 200000, dupRows: 500000, sampleValues: 10000, piiSample: 2000, overlapSample: 5000, maxCandidates: 14 };
const NULL_TOKENS = new Set(['', 'null', 'n/a', 'na', '#n/a', '-', '--', 'brak', 'none', 'nan', 'nil', 'undefined', '(blank)', '(puste)']);
const ERR_TOKENS = new Set(['#div/0!', '#value!', '#ref!', '#name?', '#num!', '#null!', '#getting_data', '#arg!', '#dziel/0!', '#adr!', '#nazwa?', '#liczba!', '#zero!', '#arg']);
const BOOL_TOKENS = { 'true': true, 'false': false, 'tak': true, 'nie': false, 'yes': true, 'no': false, 'prawda': true, 'fałsz': false, 'falsz': false, 'y': true, 'n': false };

function post(type, payload) { self.postMessage(Object.assign({ type }, payload)); }
function progress(id, text, pct) { post('progress', { id, text, pct }); }

/* ---------- Dekodowanie tekstu ---------- */
function decodeText(buffer, encoding) {
  const u8 = new Uint8Array(buffer);
  let enc = encoding && encoding !== 'auto' ? encoding : null;
  let detected = enc;
  if (!enc) {
    if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) detected = 'utf-8';
    else if (u8[0] === 0xFF && u8[1] === 0xFE) detected = 'utf-16le';
    else if (u8[0] === 0xFE && u8[1] === 0xFF) detected = 'utf-16be';
    else {
      try { new TextDecoder('utf-8', { fatal: true }).decode(u8.subarray(0, Math.min(u8.length, 4 * 1024 * 1024))); detected = 'utf-8'; }
      catch (e) { detected = 'windows-1250'; }
    }
    enc = detected;
  }
  let text;
  try { text = new TextDecoder(enc).decode(u8); } catch (e) { text = new TextDecoder('utf-8').decode(u8); detected = 'utf-8'; }
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  return { text, encoding: detected, auto: !encoding || encoding === 'auto' };
}

function detectSeparator(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 30);
  const cands = [';', ',', '\t', '|'];
  let best = ',', bestScore = -1;
  for (const c of cands) {
    const counts = lines.map(l => splitCsvLine(l, c).length);
    if (!counts.length) continue;
    const first = counts[0];
    if (first < 2) continue;
    const consistent = counts.filter(n => n === first).length / counts.length;
    const score = consistent * 100 + first;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}
function splitCsvLine(line, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
function parseCsv(text, sep, maxRows) {
  const rows = []; let row = []; let cur = ''; let q = false; const n = text.length;
  for (let i = 0; i < n; i++) {
    const ch = text.charCodeAt(i);
    if (q) {
      if (ch === 34) { if (text.charCodeAt(i + 1) === 34) { cur += '"'; i++; } else q = false; }
      else cur += text[i];
    } else if (ch === 34 && cur === '') q = true;
    else if (text[i] === sep) { row.push(cur); cur = ''; }
    else if (ch === 10 || ch === 13) {
      if (ch === 13 && text.charCodeAt(i + 1) === 10) i++;
      row.push(cur); rows.push(row); row = []; cur = '';
      if (maxRows && rows.length >= maxRows) return rows;
    } else cur += text[i];
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/* ---------- Wczytywanie arkuszy / tabel ---------- */
function normCell(v) {
  if (v instanceof Date) {
    if (isNaN(v)) return null;
    const pad = n => String(n).padStart(2, '0');
    const hasTime = v.getHours() || v.getMinutes() || v.getSeconds();
    const d = v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
    return hasTime ? d + 'T' + pad(v.getHours()) + ':' + pad(v.getMinutes()) + ':' + pad(v.getSeconds()) : d;
  }
  if (v === undefined) return null;
  if (typeof v === 'bigint') return Number(v);
  if (v !== null && typeof v === 'object') return JSON.stringify(v);
  return v;
}
function flattenObj(obj, prefix, out, depth) {
  for (const k of Object.keys(obj)) {
    const v = obj[k]; const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && depth < 2) flattenObj(v, key, out, depth + 1);
    else out[key] = Array.isArray(v) ? JSON.stringify(v) : normCell(v);
  }
  return out;
}
function recordsToGrid(records) {
  const headers = []; const idx = new Map();
  const flat = records.map(r => (r && typeof r === 'object' && !Array.isArray(r)) ? flattenObj(r, '', {}, 0) : { value: normCell(r) });
  for (const r of flat) for (const k of Object.keys(r)) if (!idx.has(k)) { idx.set(k, headers.length); headers.push(k); }
  const rows = flat.map(r => headers.map(h => (h in r ? r[h] : null)));
  return [headers].concat(rows);
}
function jsonTables(text) {
  const t = text.trim();
  let data;
  try { data = JSON.parse(t); }
  catch (e) { // NDJSON
    const lines = t.split(/\r?\n/).filter(Boolean);
    data = lines.map(l => JSON.parse(l));
  }
  const tables = [];
  if (Array.isArray(data)) tables.push({ name: 'dane', grid: recordsToGrid(data) });
  else if (data && typeof data === 'object') {
    for (const k of Object.keys(data)) {
      if (Array.isArray(data[k]) && data[k].length && typeof data[k][0] === 'object') tables.push({ name: k, grid: recordsToGrid(data[k]) });
    }
    if (!tables.length) tables.push({ name: 'dane', grid: recordsToGrid([data]) });
  }
  return tables;
}
async function parquetGrid(buffer) {
  if (!self.hyparquet) throw new Error('Biblioteka Parquet nie została wczytana');
  const records = await self.hyparquet.parquetReadObjects({ file: buffer, compressors: self.hyparquet.compressors });
  return recordsToGrid(records);
}

// Zwraca listę {name, grid(tablica wierszy, surowa, przed wyborem nagłówka)}
async function loadGrids(file, opts) {
  const ext = file.ext;
  if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm' || ext === 'xlsb' || ext === 'ods') {
    const wb = XLSX.read(file.buffer, { type: 'array', cellDates: true, dense: true });
    return wb.SheetNames.map(name => ({ name, grid: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }).map(r => r.map(normCell)) }));
  }
  if (ext === 'json' || ext === 'ndjson' || ext === 'jsonl') {
    const dec = decodeText(file.buffer, opts.encoding);
    return jsonTables(dec.text).map(t => Object.assign(t, { encoding: dec.encoding, headerFixed: true }));
  }
  if (ext === 'parquet') return [{ name: 'dane', grid: await parquetGrid(file.buffer), headerFixed: true }];
  if (ext === 'xmlrows') return [{ name: 'xml', grid: file.grid, headerFixed: true }];
  // CSV / TXT / TSV
  const dec = decodeText(file.buffer, opts.encoding);
  const sep = opts.separator && opts.separator !== 'auto' ? (opts.separator === 'tab' ? '\t' : opts.separator) : detectSeparator(dec.text);
  return [{ name: 'dane', grid: parseCsv(dec.text, sep), encoding: dec.encoding, separator: sep }];
}

function gridToTable(grid, headerRow, headerFixed) {
  const h = headerFixed ? 0 : Math.max(0, (parseInt(headerRow, 10) || 1) - 1);
  const rawHeaders = (grid[h] || []).slice();
  let width = rawHeaders.length;
  for (let i = h + 1; i < grid.length; i++) if (grid[i] && grid[i].length > width) width = grid[i].length;
  const headers = []; const seen = new Map();
  for (let c = 0; c < width; c++) {
    let name = rawHeaders[c] == null ? '' : String(rawHeaders[c]).trim();
    if (!name) name = 'Kolumna_' + (c + 1);
    const k = name.toLowerCase();
    if (seen.has(k)) { const n = seen.get(k) + 1; seen.set(k, n); name = name + '_' + n; } else seen.set(k, 1);
    headers.push(name);
  }
  const rows = []; let emptyRows = 0;
  for (let i = h + 1; i < grid.length; i++) {
    const r = grid[i] || [];
    let any = false;
    const row = new Array(width);
    for (let c = 0; c < width; c++) {
      let v = r[c]; if (v === undefined) v = null;
      if (typeof v === 'string' && v.trim() === '') v = v === '' ? null : v;
      if (v !== null && v !== '') any = true;
      row[c] = v;
    }
    if (any) rows.push(row); else emptyRows++;
  }
  return { headers, rows, emptyRows, skippedTop: h };
}

/* ---------- Klasyfikacja wartości ---------- */
const reISO = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const reYMDslash = /^(\d{4})\/(\d{1,2})\/(\d{1,2})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const reDot = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const reSlash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const reDash = /^(\d{1,2})-(\d{1,2})-(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const reYM = /^(\d{4})-(\d{2})$/;
const reIntPlain = /^[+-]?\d+$/;
const reDecDot = /^[+-]?\d*\.\d+$/;
const reDecComma = /^[+-]?\d*,\d+$/;
const reThouSpaceComma = /^[+-]?\d{1,3}(?:[ \u00a0]\d{3})+(?:,\d+)?$/;
const reThouDotComma = /^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/;
const reThouCommaDot = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
const reCurrency = /^([+-]?[\d \u00a0.,]+)\s?(zł|pln|eur|€|usd|\$)$/i;
const rePct = /^([+-]?[\d.,]+)\s?%$/;

function mkDate(y, m, d, hh, mi, ss) {
  y = +y; m = +m; d = +d;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1800 || y > 2200) return null;
  const t = Date.UTC(y, m - 1, d, +(hh || 0), +(mi || 0), +(ss || 0));
  const dt = new Date(t);
  if (dt.getUTCDate() !== d) return null;
  return t;
}
function parseNumberString(s, decimal) {
  let style = null, n = NaN;
  if (reIntPlain.test(s)) return { n: +s, style: 'int' };
  if (decimal === ',') {
    if (reDecComma.test(s) || reThouSpaceComma.test(s) || reThouDotComma.test(s)) { n = +s.replace(/[ \u00a0.]/g, '').replace(',', '.'); style = 'comma'; }
  } else if (decimal === '.') {
    if (reDecDot.test(s) || reThouCommaDot.test(s)) { n = +s.replace(/,/g, ''); style = 'dot'; }
  } else {
    if (reDecComma.test(s) || reThouSpaceComma.test(s) || reThouDotComma.test(s)) { n = +s.replace(/[ \u00a0.]/g, '').replace(',', '.'); style = 'comma'; }
    else if (reDecDot.test(s) || reThouCommaDot.test(s)) { n = +s.replace(/,/g, ''); style = 'dot'; }
  }
  if (style && isFinite(n)) return { n, style };
  return null;
}
function classify(v, opts) {
  if (v === null || v === undefined) return { t: 'null' };
  if (typeof v === 'number') return isFinite(v) ? { t: Number.isInteger(v) ? 'int' : 'dec', n: v, fmt: 'num' } : { t: 'error', raw: String(v) };
  if (typeof v === 'boolean') return { t: 'bool', b: v };
  const raw = String(v);
  const s = raw.trim();
  const low = s.toLowerCase();
  if (NULL_TOKENS.has(low)) return { t: 'null', placeholder: s !== '' };
  if (ERR_TOKENS.has(low)) return { t: 'error', raw: s, excelErr: true };
  if (low in BOOL_TOKENS && low.length > 1) return { t: 'bool', b: BOOL_TOKENS[low], fmt: low };
  let m;
  if ((m = reISO.exec(s))) { const d = mkDate(m[1], m[2], m[3], m[4], m[5], m[6]); if (d !== null) return { t: m[4] ? 'datetime' : 'date', d, fmt: 'RRRR-MM-DD' }; }
  if ((m = reDot.exec(s))) { const d = mkDate(m[3], m[2], m[1], m[4], m[5], m[6]); if (d !== null) return { t: m[4] ? 'datetime' : 'date', d, fmt: 'DD.MM.RRRR' }; }
  if ((m = reYMDslash.exec(s))) { const d = mkDate(m[1], m[2], m[3], m[4], m[5], m[6]); if (d !== null) return { t: m[4] ? 'datetime' : 'date', d, fmt: 'RRRR/MM/DD' }; }
  if ((m = reSlash.exec(s)) || (m = reDash.exec(s))) {
    const a = +m[1], b = +m[2]; const sepc = s.includes('/') ? '/' : '-';
    let order = opts.dateFormat && opts.dateFormat !== 'auto' ? opts.dateFormat : (a > 12 ? 'DMY' : b > 12 ? 'MDY' : 'DMY');
    const ambiguous = a <= 12 && b <= 12 && (!opts.dateFormat || opts.dateFormat === 'auto');
    const d = order === 'MDY' ? mkDate(m[3], a, b, m[4], m[5], m[6]) : mkDate(m[3], b, a, m[4], m[5], m[6]);
    if (d !== null) return { t: m[4] ? 'datetime' : 'date', d, fmt: (order === 'MDY' ? 'MM' + sepc + 'DD' : 'DD' + sepc + 'MM') + sepc + 'RRRR', ambiguous };
  }
  if ((m = reYM.exec(s))) { const d = mkDate(m[1], m[2], 1); if (d !== null) return { t: 'date', d, fmt: 'RRRR-MM', monthOnly: true }; }
  const num = parseNumberString(s, opts.decimal);
  if (num) {
    const lz = num.style === 'int' && /^[+-]?0\d/.test(s);
    return { t: num.style === 'int' ? 'int' : 'dec', n: num.n, fmt: num.style, leadingZero: lz, textNum: true };
  }
  if ((m = reCurrency.exec(s))) { const nn = parseNumberString(m[1].trim(), opts.decimal); if (nn) return { t: 'dec', n: nn.n, fmt: 'waluta-tekst', textNum: true }; }
  if ((m = rePct.exec(s))) { const nn = parseNumberString(m[1].trim(), opts.decimal); if (nn) return { t: 'dec', n: nn.n / 100, fmt: 'procent-tekst', textNum: true }; }
  return { t: 'text', s };
}

/* ---------- Wykrywanie danych osobowych ---------- */
const reEmail = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const rePhone = /^(\+?\d{2}[\s-]?)?(\(?\d{2,3}\)?[\s-]?)?\d{3}[\s-]?\d{2,3}[\s-]?\d{2,3}$/;
const rePostal = /^\d{2}-\d{3}$/;
const reIban = /^[A-Z]{2}\d{2}[ ]?(\d{4}[ ]?){4,7}\d{0,4}$/;
const reIP = /^(\d{1,3}\.){3}\d{1,3}$/;
function peselOk(s) { if (!/^\d{11}$/.test(s)) return false; const w = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3]; let sum = 0; for (let i = 0; i < 10; i++) sum += w[i] * +s[i]; return (10 - sum % 10) % 10 === +s[10]; }
function nipOk(s) { s = s.replace(/[-\s]/g, ''); if (!/^\d{10}$/.test(s)) return false; const w = [6, 5, 7, 2, 3, 4, 5, 6, 7]; let sum = 0; for (let i = 0; i < 9; i++) sum += w[i] * +s[i]; return sum % 11 === +s[9]; }
function luhn(s) { s = s.replace(/[\s-]/g, ''); if (!/^\d{13,19}$/.test(s)) return false; let sum = 0, alt = false; for (let i = s.length - 1; i >= 0; i--) { let n = +s[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; } return sum % 10 === 0; }

/* ---------- Profilowanie kolumny ---------- */
function profileTable(tbl, opts) {
  const { headers, rows } = tbl;
  const n = rows.length;
  const cols = headers.map((h, ci) => ({
    name: h, index: ci, counts: { null: 0, int: 0, dec: 0, date: 0, datetime: 0, bool: 0, text: 0, error: 0 },
    placeholders: 0, excelErrors: 0, errorExamples: [], numMin: Infinity, numMax: -Infinity, sum: 0, numCount: 0, negatives: 0,
    dateMin: Infinity, dateMax: -Infinity, monthStart: 0, timePart: 0, dateFormats: {}, numStyles: {}, ambiguousDates: 0,
    leadingZero: 0, textNum: 0, spaces: 0, textMin: null, textMax: null, lenMax: 0, lenSum: 0, lenCount: 0,
    distinct: new Map(), distinctCapped: false, sample: [], sampleSeen: 0, piiSample: [], typeExamples: {}
  }));
  for (let r = 0; r < n; r++) {
    const row = rows[r];
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c]; const v = row[c];
      const k = classify(v, opts);
      col.counts[k.t]++;
      if (!col.typeExamples[k.t] && k.t !== 'null') col.typeExamples[k.t] = String(v).slice(0, 60);
      if (k.t === 'null') { if (k.placeholder) col.placeholders++; continue; }
      if (k.t === 'error') { if (k.excelErr) col.excelErrors++; if (col.errorExamples.length < 5) col.errorExamples.push({ row: r + 1, value: String(v).slice(0, 60) }); }
      if (typeof v === 'string') {
        if (v !== v.trim()) col.spaces++;
        const L = v.length; if (L > col.lenMax) col.lenMax = L; col.lenSum += L; col.lenCount++;
      }
      if (k.t === 'int' || k.t === 'dec') {
        col.numCount++; col.sum += k.n; if (k.n < col.numMin) col.numMin = k.n; if (k.n > col.numMax) col.numMax = k.n; if (k.n < 0) col.negatives++;
        if (k.fmt) col.numStyles[k.fmt] = (col.numStyles[k.fmt] || 0) + 1;
        if (k.leadingZero) col.leadingZero++; if (k.textNum) col.textNum++;
        col.sampleSeen++;
        if (col.sample.length < LIMITS.sampleValues) col.sample.push(k.n);
        else { const j = Math.floor(Math.random() * col.sampleSeen); if (j < LIMITS.sampleValues) col.sample[j] = k.n; }
      } else if (k.t === 'date' || k.t === 'datetime') {
        if (k.d < col.dateMin) col.dateMin = k.d; if (k.d > col.dateMax) col.dateMax = k.d;
        const dd = new Date(k.d); if (dd.getUTCDate() === 1) col.monthStart++;
        if (dd.getUTCHours() || dd.getUTCMinutes() || dd.getUTCSeconds()) col.timePart++;
        col.dateFormats[k.fmt] = (col.dateFormats[k.fmt] || 0) + 1; if (k.ambiguous) col.ambiguousDates++;
      } else if (k.t === 'text') {
        const s = k.s; if (col.textMin === null || s < col.textMin) col.textMin = s; if (col.textMax === null || s > col.textMax) col.textMax = s;
      }
      if (col.piiSample.length < LIMITS.piiSample && (k.t === 'text' || k.t === 'int')) col.piiSample.push(String(v).trim());
      // distinct
      const key = typeof v === 'string' ? v : String(v);
      if (!col.distinctCapped) {
        const cur = col.distinct.get(key);
        if (cur !== undefined) col.distinct.set(key, cur + 1);
        else if (col.distinct.size < LIMITS.distinctCap) col.distinct.set(key, 1);
        else col.distinctCapped = true;
      } else { const cur = col.distinct.get(key); if (cur !== undefined) col.distinct.set(key, cur + 1); }
    }
  }
  return cols.map(col => finalizeColumn(col, n));
}
function median(arr) { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
function finalizeColumn(col, n) {
  const c = col.counts; const nonNull = n - c.null;
  const typeOrder = ['int', 'dec', 'date', 'datetime', 'bool', 'text', 'error'];
  let main = 'null', mainCount = 0;
  for (const t of typeOrder) if (c[t] > mainCount) { main = t; mainCount = c[t]; }
  // liczby całkowite + dziesiętne traktujemy razem
  const numAll = c.int + c.dec; const dateAll = c.date + c.datetime;
  let detected = main;
  if (numAll >= mainCount && numAll > 0) detected = c.dec > 0 ? 'dec' : 'int';
  if (dateAll >= mainCount && dateAll > 0) detected = c.datetime > 0 ? 'datetime' : 'date';
  const consistentCount = detected === 'dec' || detected === 'int' ? numAll : detected === 'date' || detected === 'datetime' ? dateAll : c[detected] || 0;
  const mismatches = nonNull - consistentCount;
  // przykłady niezgodności typu
  const mismatchExamples = [];
  for (const t of typeOrder) {
    const fam = (t === 'int' || t === 'dec') ? 'num' : (t === 'date' || t === 'datetime') ? 'date' : t;
    const dfam = (detected === 'int' || detected === 'dec') ? 'num' : (detected === 'date' || detected === 'datetime') ? 'date' : detected;
    if (fam !== dfam && c[t] > 0 && col.typeExamples[t]) mismatchExamples.push({ type: t, count: c[t], example: col.typeExamples[t] });
  }
  const distinctCount = col.distinct.size;
  // top values
  const top = [...col.distinct.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([value, count]) => ({ value: value.length > 80 ? value.slice(0, 80) + '…' : value, count }));
  const dupKeys = [];
  for (const [k, v] of col.distinct) { if (v > 1) { dupKeys.push([k, v]); if (dupKeys.length > 2000) break; } }
  dupKeys.sort((a, b) => b[1] - a[1]);
  // warianty wielkości liter / spacji
  let caseVariantGroups = 0; const caseExamples = [];
  if (detected === 'text' && distinctCount <= 50000) {
    const g = new Map();
    for (const k of col.distinct.keys()) { const nk = k.trim().toLowerCase().replace(/\s+/g, ' '); if (!g.has(nk)) g.set(nk, [k]); else g.get(nk).push(k); }
    for (const arr of g.values()) if (arr.length > 1) { caseVariantGroups++; if (caseExamples.length < 3) caseExamples.push(arr.slice(0, 3)); }
  }
  // PII
  const pii = detectPII(col);
  const out = {
    name: col.name, index: col.index, rows: n, nonNull, nullCount: c.null, nullPct: n ? c.null / n : 0, placeholders: col.placeholders,
    typeCounts: c, detected, mismatches, mismatchExamples, excelErrors: col.excelErrors, errorExamples: col.errorExamples,
    distinct: distinctCount, distinctCapped: col.distinctCapped, uniquePct: nonNull ? distinctCount / nonNull : 0,
    isUnique: !col.distinctCapped && nonNull > 0 && distinctCount === nonNull,
    top, dupKeyExamples: dupKeys.slice(0, 5).map(([value, count]) => ({ value, count })), dupKeyCount: dupKeys.length,
    numMin: col.numCount ? col.numMin : null, numMax: col.numCount ? col.numMax : null, sum: col.numCount ? col.sum : null,
    mean: col.numCount ? col.sum / col.numCount : null, median: median(col.sample), numCount: col.numCount, negatives: col.negatives,
    sampledMedian: col.sampleSeen > col.sample.length,
    dateMin: dateAll ? new Date(col.dateMin).toISOString().slice(0, 10) : null, dateMax: dateAll ? new Date(col.dateMax).toISOString().slice(0, 10) : null,
    dateCount: dateAll, monthStartShare: dateAll ? col.monthStart / dateAll : 0, timePart: col.timePart, dateFormats: col.dateFormats, ambiguousDates: col.ambiguousDates,
    numStyles: col.numStyles, leadingZero: col.leadingZero, textNum: col.textNum, spaces: col.spaces,
    textMin: col.textMin, textMax: col.textMax, lenMax: col.lenMax, lenAvg: col.lenCount ? col.lenSum / col.lenCount : 0,
    caseVariantGroups, caseExamples, pii
  };
  out._distinctMap = col.distinct; // usuwane przed wysłaniem
  return out;
}
function detectPII(col) {
  const name = col.name.toLowerCase();
  const vals = col.piiSample; const m = vals.length; const res = [];
  if (m) {
    let email = 0, pesel = 0, phone = 0, nip = 0, iban = 0, card = 0, postal = 0, ip = 0;
    for (const v of vals) {
      if (reEmail.test(v)) email++;
      if (peselOk(v)) pesel++;
      else if (nipOk(v) && /^[\d -]{10,13}$/.test(v)) nip++;
      if (rePhone.test(v) && v.replace(/\D/g, '').length >= 9 && v.replace(/\D/g, '').length <= 12 && !peselOk(v)) phone++;
      if (reIban.test(v.replace(/\s/g, ''))) iban++;
      if (v.replace(/[\s-]/g, '').length >= 13 && luhn(v)) card++;
      if (rePostal.test(v)) postal++;
      if (reIP.test(v)) ip++;
    }
    const share = x => x / m;
    if (share(email) > 0.3) res.push({ kind: 'e-mail', basis: 'wartości', share: share(email) });
    if (share(pesel) > 0.3) res.push({ kind: 'PESEL', basis: 'wartości (suma kontrolna)', share: share(pesel) });
    if (share(nip) > 0.3) res.push({ kind: 'NIP', basis: 'wartości (suma kontrolna)', share: share(nip) });
    if (share(phone) > 0.3 && !/id|kod|code|nr_?dok|numer_?dok/.test(name)) res.push({ kind: 'telefon', basis: 'wartości', share: share(phone) });
    if (share(iban) > 0.3) res.push({ kind: 'numer konta (IBAN)', basis: 'wartości', share: share(iban) });
    if (share(card) > 0.3) res.push({ kind: 'numer karty płatniczej', basis: 'wartości (Luhn)', share: share(card) });
    if (share(postal) > 0.3) res.push({ kind: 'kod pocztowy', basis: 'wartości', share: share(postal) });
    if (share(ip) > 0.3) res.push({ kind: 'adres IP', basis: 'wartości', share: share(ip) });
  }
  const nameRules = [
    [/(^|[_\s.])(imie|imię|first.?name|firstname|given.?name)([_\s.]|$)/, 'imię'],
    [/(nazwisko|last.?name|surname|family.?name)/, 'nazwisko'],
    [/(^|[_\s.])(adres|address|ulica|street)([_\s.]|$)/, 'adres'],
    [/(pesel)/, 'PESEL'], [/(e-?mail|mail)/, 'e-mail'], [/(telefon|phone|tel\b|mobile|komórka|komorka)/, 'telefon'],
    [/(data.?urodz|birth|dob\b)/, 'data urodzenia'], [/(salary|wynagrodz|pensja)/, 'wynagrodzenie'], [/(iban|konto.?bank|account.?iban)/, 'numer konta'],
    [/(dowod|dowód|passport|paszport)/, 'dokument tożsamości'], [/(plec|płeć|gender)/, 'płeć'], [/(diagnoz|choroba|health|zdrow)/, 'dane o zdrowiu']
  ];
  for (const [re, kind] of nameRules) if (re.test(name) && !res.some(r => r.kind === kind)) res.push({ kind, basis: 'nazwa kolumny', share: null });
  return res;
}

/* ---------- Duplikaty wierszy i grain ---------- */
function rowKey(row, idxs) { let s = ''; for (let i = 0; i < idxs.length; i++) { const v = row[idxs[i]]; s += (v === null ? '\u0000' : String(v).trim()) + '\u0001'; } return s; }
function analyzeDuplicates(tbl) {
  const n = Math.min(tbl.rows.length, LIMITS.dupRows);
  const all = tbl.headers.map((_, i) => i);
  const seen = new Map(); let dups = 0; let example = null; const keep = [];
  for (let r = 0; r < n; r++) {
    const k = rowKey(tbl.rows[r], all);
    const prev = seen.get(k);
    if (prev === undefined) { seen.set(k, r); keep.push(r); }
    else { dups++; if (!example) example = { firstRow: prev + 1, dupRow: r + 1, values: tbl.rows[r].slice(0, 12).map(v => v === null ? null : String(v).slice(0, 40)) }; }
  }
  return { duplicateRows: dups, example, checkedRows: n, sampled: tbl.rows.length > n, keepIdx: keep };
}
function detectGrain(tbl, prof, keepIdx) {
  const n = keepIdx.length;
  const limit = Math.min(n, LIMITS.grainRows);
  const idxRows = limit < n ? keepIdx.filter((_, i) => i % Math.ceil(n / limit) === 0) : keepIdx;
  const idLike = /(^|[_\s.])(id|kod|code|nr|no|numer|number|key|klucz|sku|symbol|indeks|ean)([_\s.]|$)|id$|ID$|Id$|Nr$|Kod/;
  const cand = prof.map((p, i) => ({ p, i })).filter(({ p }) => p.nonNull > 0 && p.distinct > 1 && p.nullPct <= 0.05 && p.lenAvg <= 60 && !(p.detected === 'dec' && !idLike.test(p.name)));
  cand.sort((a, b) => {
    const ia = idLike.test(a.p.name) ? 1 : 0, ib = idLike.test(b.p.name) ? 1 : 0;
    if (ia !== ib) return ib - ia;
    return b.p.uniquePct - a.p.uniquePct;
  });
  const C = cand.slice(0, LIMITS.maxCandidates).map(c => c.i);
  const results = []; let tested = 0;
  const isUnique = (idxs) => {
    tested++;
    const s = new Set();
    for (const r of idxRows) { const k = rowKey(tbl.rows[r], idxs); if (s.has(k)) return false; s.add(k); }
    return true;
  };
  const supersetOfFound = (combo) => results.some(res => res.every(x => combo.includes(x)));
  for (const i of C) if (isUnique([i])) results.push([i]);
  if (results.length < 3) for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) { const combo = [C[a], C[b]]; if (!supersetOfFound(combo) && isUnique(combo)) results.push(combo); if (results.length >= 6) break; }
  if (!results.length) for (let a = 0; a < C.length && tested < 600; a++) for (let b = a + 1; b < C.length; b++) for (let c = b + 1; c < C.length; c++) { const combo = [C[a], C[b], C[c]]; if (!supersetOfFound(combo) && isUnique(combo)) results.push(combo); if (results.length >= 4 || tested > 600) break; }
  // gdy brak — najlepsza kombinacja z przykładem duplikatu
  let bestNonUnique = null;
  if (!results.length && C.length) {
    const combo = C.slice(0, Math.min(3, C.length));
    const m = new Map(); let ex = null;
    for (const r of idxRows) { const k = rowKey(tbl.rows[r], combo); const prev = m.get(k); if (prev !== undefined) { m.set(k, prev + 1); } else m.set(k, 1); }
    let dupCount = 0; for (const [k, v] of m) if (v > 1) { dupCount++; if (!ex || v > ex.count) ex = { key: k.split('\u0001').slice(0, -1), count: v }; }
    bestNonUnique = { columns: combo, duplicateKeys: dupCount, example: ex };
  }
  return { combos: results.map(cb => cb.map(i => tbl.headers[i])), candidates: C.map(i => tbl.headers[i]), sampled: idxRows.length < keepIdx.length, rowsChecked: idxRows.length, bestNonUnique: bestNonUnique ? { columns: bestNonUnique.columns.map(i => tbl.headers[i]), duplicateKeys: bestNonUnique.duplicateKeys, example: bestNonUnique.example } : null };
}

/* ---------- Nakładanie wartości między tabelami ---------- */
function normKey(k) { let s = String(k).trim().toUpperCase(); if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, ''); if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, ''); return s; }
function keyCapable(p) { return p.nonNull > 0 && p.distinct >= 2 && (p.detected === 'text' || p.detected === 'int') && p.lenAvg <= 40 && !p.distinctCapped; }
function crossAnalysis(tables, hints) {
  const cols = [];
  for (const t of tables) for (const p of t.columns) if (keyCapable(p)) {
    const norm = new Map(); let rawEqNorm = true;
    for (const [k, v] of p._distinctMap) { const nk = normKey(k); if (nk !== k) rawEqNorm = false; norm.set(nk, (norm.get(nk) || 0) + v); }
    cols.push({ t: t.id, c: p.name, p, norm, rawEqNorm, isUnique: p.isUnique });
  }
  const hintSet = new Set((hints || []).map(h => [h.t1, h.c1, h.t2, h.c2].join('|')));
  const pairs = [];
  const sampleKeys = (map) => { const keys = [...map.keys()]; if (keys.length <= LIMITS.overlapSample) return { keys, sampled: false }; const step = keys.length / LIMITS.overlapSample; const out = []; for (let i = 0; i < LIMITS.overlapSample; i++) out.push(keys[Math.floor(i * step)]); return { keys: out, sampled: true }; };
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) {
    const A = cols[i], B = cols[j];
    if (A.t === B.t) continue;
    const hinted = hintSet.has([A.t, A.c, B.t, B.c].join('|')) || hintSet.has([B.t, B.c, A.t, A.c].join('|'));
    const sa = sampleKeys(A.norm), sb = sampleKeys(B.norm);
    let inB = 0; for (const k of sa.keys) if (B.norm.has(k)) inB++;
    let inA = 0; const orphansB = []; let orphanBCount = 0;
    for (const k of sb.keys) { if (A.norm.has(k)) inA++; else { orphanBCount++; if (orphansB.length < 5) orphansB.push(k); } }
    const aInB = sa.keys.length ? inB / sa.keys.length : 0, bInA = sb.keys.length ? inA / sb.keys.length : 0;
    if (Math.max(aInB, bInA) < 0.2 && !hinted) continue;
    if (inA === 0 && inB === 0 && !hinted) continue;
    // przykład zwielokrotnienia
    let fan = null;
    const smaller = A.norm.size <= B.norm.size ? A : B, larger = smaller === A ? B : A;
    let checked = 0;
    for (const [k, cs] of smaller.norm) { if (++checked > 20000) break; const cl = larger.norm.get(k); if (cl !== undefined) { const prod = cs * cl; if (!fan || prod > fan.product) fan = { value: k, countA: smaller === A ? cs : cl, countB: smaller === A ? cl : cs, product: prod }; } }
    const orphansA = []; let orphanACount = 0;
    for (const k of sa.keys) if (!B.norm.has(k)) { orphanACount++; if (orphansA.length < 5) orphansA.push(k); }
    pairs.push({
      t1: A.t, c1: A.c, t2: B.t, c2: B.c, hinted,
      distinct1: A.norm.size, distinct2: B.norm.size, unique1: A.isUnique && A.norm.size === A.p.distinct, unique2: B.isUnique && B.norm.size === B.p.distinct,
      rows1: A.p.nonNull, rows2: B.p.nonNull,
      contain1in2: aInB, contain2in1: bInA, sampled: sa.sampled || sb.sampled,
      orphans2: orphansB, orphan2Est: sb.sampled ? Math.round(orphanBCount / sb.keys.length * B.norm.size) : orphanBCount,
      orphans1: orphansA, orphan1Est: sa.sampled ? Math.round(orphanACount / sa.keys.length * A.norm.size) : orphanACount,
      normalizedMatch: !(A.rawEqNorm && B.rawEqNorm), fan
    });
  }
  return pairs;
}

/* ---------- Główne operacje ---------- */
async function inspect(msg) {
  const file = FILES.get(msg.fileId);
  const opts = msg.options || {};
  const grids = await loadGrids(file, opts);
  const sheets = grids.map(g => ({ name: g.name, totalRows: g.grid.length, preview: g.grid.slice(0, 25).map(r => (r || []).slice(0, 40).map(v => v === null || v === undefined ? null : String(v).slice(0, 80))), headerFixed: !!g.headerFixed }));
  return { sheets, encoding: grids[0] && grids[0].encoding || null, separator: grids[0] && grids[0].separator || null };
}
async function analyze(msg) {
  const id = msg.id; const tables = [];
  let fi = 0;
  for (const f of msg.files) {
    fi++;
    const file = FILES.get(f.fileId);
    if (!file) continue;
    progress(id, 'Wczytywanie: ' + file.name, Math.round((fi - 1) / msg.files.length * 50));
    let grids;
    try { grids = await loadGrids(file, f.options || {}); }
    catch (e) { post('fileError', { id, fileId: f.fileId, error: String(e && e.message || e) }); continue; }
    const wanted = f.options && f.options.sheets && f.options.sheets.length ? f.options.sheets : grids.map(g => g.name);
    for (const g of grids) {
      if (!wanted.includes(g.name)) continue;
      const tbl = gridToTable(g.grid, (f.options && f.options.headerRows && f.options.headerRows[g.name]) || (f.options && f.options.headerRow) || 1, g.headerFixed);
      if (!tbl.headers.length) continue;
      progress(id, 'Profilowanie: ' + file.name + (grids.length > 1 ? ' / ' + g.name : ''), Math.round((fi - 0.5) / msg.files.length * 50));
      const opts = { decimal: (f.options && f.options.decimal) || 'auto', dateFormat: (f.options && f.options.dateFormat) || 'auto' };
      const columns = profileTable(tbl, opts);
      const dup = analyzeDuplicates(tbl);
      const grain = detectGrain(tbl, columns, dup.keepIdx);
      const tid = f.fileId + '::' + g.name;
      tables.push({
        id: tid, fileId: f.fileId, fileName: file.name, sheet: g.name, multiSheet: grids.filter(x => wanted.includes(x.name)).length > 1, rowCount: tbl.rows.length, colCount: tbl.headers.length,
        headers: tbl.headers, emptyRowsRemoved: tbl.emptyRows, skippedTop: tbl.skippedTop, columns,
        duplicates: { duplicateRows: dup.duplicateRows, example: dup.example, checkedRows: dup.checkedRows, sampled: dup.sampled },
        grain, preview: tbl.rows.slice(0, 200).map(r => r.map(v => v === null ? null : (typeof v === 'string' ? v.slice(0, 120) : v))),
        encoding: g.encoding || null, separator: g.separator || null, options: f.options || {}
      });
    }
  }
  progress(id, 'Analiza powiązań między tabelami', 70);
  const pairs = crossAnalysis(tables, msg.hints);
  for (const t of tables) for (const c of t.columns) delete c._distinctMap;
  progress(id, 'Gotowe', 100);
  return { tables, pairs };
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  try {
    if (msg.type === 'register') { FILES.set(msg.fileId, { name: msg.name, ext: msg.ext, buffer: msg.buffer, grid: msg.grid }); post('result', { id: msg.id, result: { ok: true } }); }
    else if (msg.type === 'unregister') { FILES.delete(msg.fileId); post('result', { id: msg.id, result: { ok: true } }); }
    else if (msg.type === 'clear') { FILES.clear(); post('result', { id: msg.id, result: { ok: true } }); }
    else if (msg.type === 'inspect') post('result', { id: msg.id, result: await inspect(msg) });
    else if (msg.type === 'analyze') post('result', { id: msg.id, result: await analyze(msg) });
    else post('error', { id: msg.id, error: 'Nieznana operacja ' + msg.type });
  } catch (e) { post('error', { id: msg.id, error: String(e && e.message || e) }); }
};
