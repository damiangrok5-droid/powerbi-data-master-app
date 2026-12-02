// Narzędzia wspólne: escapowanie, formatowanie, etykiety pewności i typów.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf0 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });
export const fmtInt = (n) => n == null || !isFinite(n) ? '—' : nf0.format(n);
export const fmtNum = (n) => n == null || !isFinite(n) ? '—' : nf2.format(n);
export const fmtPct = (x, d = 1) => x == null || !isFinite(x) ? '—' : new Intl.NumberFormat('pl-PL', { style: 'percent', maximumFractionDigits: d }).format(x);
export const fmtBytes = (b) => b == null ? '—' : b < 1024 ? b + ' B' : b < 1048576 ? nf2.format(b / 1024) + ' KB' : nf2.format(b / 1048576) + ' MB';
export function plural(n, one, few, many) { const a = Math.abs(n); if (a === 1) return one; const d = a % 10, h = a % 100; return d >= 2 && d <= 4 && !(h >= 12 && h <= 14) ? few : many; }
export const pl = (n, one, few, many) => fmtInt(n) + ' ' + plural(n, one, few, many);
export function uid(p = 'id') { return p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
export function stripDiacritics(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L'); }
export function tokens(name) {
  return stripDiacritics(String(name)).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}
export function lev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = new Array(n + 1).fill(0).map((_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
export function nameSim(a, b) {
  const x = tokens(a).join(''), y = tokens(b).join('');
  if (!x || !y) return 0;
  return 1 - lev(x, y) / Math.max(x.length, y.length);
}
export function pascal(s) { return tokens(s).map(t => t.charAt(0).toUpperCase() + t.slice(1)).join(''); }
export function confLabel(c) { return c >= 0.8 ? 'wysoka' : c >= 0.55 ? 'średnia' : 'niska'; }
export function confClass(c) { return c >= 0.8 ? 'ok' : c >= 0.55 ? 'warn' : 'bad'; }
export function confBadge(c, prefix = 'Pewność') {
  if (c == null) return '';
  return `<span class="chip chip-${confClass(c)}" title="${esc(prefix)}: ${Math.round(c * 100)}%"><span class="dot"></span>${esc(prefix)} ${confLabel(c)} · ${Math.round(c * 100)}%</span>`;
}
// Rodzaj informacji: fakt z danych, założenie, rekomendacja
export function kindTag(kind) {
  const map = { fakt: ['Fakt z danych', 'fact'], zalozenie: ['Założenie', 'assume'], rekomendacja: ['Rekomendacja', 'rec'], decyzja: ['Wymaga decyzji', 'decide'] };
  const [label, cls] = map[kind] || [kind, 'fact'];
  return `<span class="kind kind-${cls}">${label}</span>`;
}
export const TYPE_LABEL = { int: 'liczba całkowita', dec: 'liczba dziesiętna', date: 'data', datetime: 'data i czas', bool: 'logiczna', text: 'tekst', error: 'błędy', null: 'pusta', mixed: 'mieszany' };
export const PBI_TYPE = { int: 'Liczba całkowita (Int64)', dec: 'Liczba dziesiętna', fixed: 'Stała liczba dziesiętna (waluta)', date: 'Data', datetime: 'Data/godzina', bool: 'Prawda/fałsz', text: 'Tekst' };
export const M_TYPE = { int: 'Int64.Type', dec: 'type number', fixed: 'Currency.Type', date: 'type date', datetime: 'type datetime', bool: 'type logical', text: 'type text' };
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function download(name, content, mime) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'application/octet-stream' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export function mIdent(name) { return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : '#"' + String(name).replace(/"/g, '""') + '"'; }
export function mStr(s) { return '"' + String(s).replace(/"/g, '""') + '"'; }
export function daxTable(name) { return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : "'" + String(name).replace(/'/g, "''") + "'"; }
export function daxCol(t, c) { return daxTable(t) + '[' + String(c).replace(/]/g, ']]') + ']'; }
export const icon = (name, size = 18) => `<svg class="ic" width="${size}" height="${size}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export function table(headers, rows, opts = {}) {
  if (!rows.length) return `<p class="muted">${esc(opts.empty || 'Brak pozycji')}</p>`;
  return `<div class="tbl-wrap"><table class="tbl${opts.cls ? ' ' + opts.cls : ''}"><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
export function emptyState(title, text, action) {
  return `<div class="empty">${icon('database', 28)}<h3>${esc(title)}</h3><p>${esc(text)}</p>${action || ''}</div>`;
}
