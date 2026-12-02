import { esc, fmtInt, fmtNum, fmtPct, TYPE_LABEL, PBI_TYPE, confBadge, kindTag } from '../util.js';
import { head, needData, wireCommon, tablePicker, tableLabel, scoreHtml, roleChip } from './_common.js';
import { suggestType } from '../mapping.js';
function flags(c, k, t, D) {
  const f = [];
  if (c.nonNull === 0) f.push('<span class="chip chip-bad">pusta</span>');
  else if (c.distinct === 1) f.push('<span class="chip chip-warn">stała</span>');
  if (k.role === 'klucz') f.push('<span class="chip chip-info">ID</span>');
  if (c.isUnique && c.nullCount === 0 && k.role === 'klucz') f.push('<span class="chip chip-ok">PK?</span>');
  const fk = D.relations.find(r => r.manyTable === t.id && r.manyCol === c.name && r.card !== '*:*');
  if (fk) f.push(`<span class="chip chip-info" title="${esc(D.tables.find(x => x.id === fk.oneTable).fileName + '[' + fk.oneCol + ']')}">FK?</span>`);
  if (c.pii && c.pii.length) f.push(`<span class="chip chip-bad" title="${esc(c.pii.map(p => p.kind + ' — ' + p.basis).join('; '))}">dane osobowe</span>`);
  if (k.role === 'opis') f.push('<span class="chip">opis</span>');
  if (k.ambiguous) f.push('<span class="chip chip-warn">do potwierdzenia</span>');
  return f.join(' ');
}
function minmax(c) {
  if (c.dateMin) return [c.dateMin, c.dateMax];
  if (c.numMin != null) return [fmtNum(c.numMin), fmtNum(c.numMax)];
  return [c.textMin == null ? '—' : String(c.textMin).slice(0, 24), c.textMax == null ? '—' : String(c.textMax).slice(0, 24)];
}
function issues(c) {
  const a = [];
  if (c.mismatches) a.push(`${c.mismatches} niezgodnych z typem`);
  if (c.excelErrors) a.push(`${c.excelErrors} błędów Excela`);
  const df = Object.keys(c.dateFormats || {}); if (df.length > 1) a.push(`formaty dat: ${df.join(', ')}`);
  const ns = Object.keys(c.numStyles || {}).filter(s => s === 'comma' || s === 'dot'); if (ns.length > 1) a.push('przecinek i kropka dziesiętna');
  if (c.placeholders) a.push(`${c.placeholders} braków jako tekst`);
  if (c.spaces) a.push(`${c.spaces} ze spacjami`);
  if (c.caseVariantGroups) a.push(`${c.caseVariantGroups} grup wielkości liter`);
  if (c.leadingZero) a.push(`${c.leadingZero} z zerami wiodącymi`);
  return a.join('; ') || '—';
}
export function render(ctx) {
  const nd = needData(ctx, 'profil kolumn'); if (nd) return head('Profilowanie danych', '') + nd;
  const D = ctx.D; const sel = ctx.state.ui.profileTable && D.tables.find(t => t.id === ctx.state.ui.profileTable) ? ctx.state.ui.profileTable : D.tables[0].id;
  const t = D.tables.find(x => x.id === sel); const s = D.sem[t.id]; const q = D.quality.tables[t.id]; const cq = D.quality.columns[t.id];
  const sampledAny = t.grain.sampled || t.duplicates.sampled || t.columns.some(c => c.distinctCapped);
  return `${head('Profilowanie danych', `Statystyki każdej kolumny policzone w przeglądarce. ${kindTag('fakt')} wartości liczbowe pochodzą z danych; typ sugerowany i rola to ${kindTag('rekomendacja')}.`)}
  <div class="toolbar">${tablePicker(D, sel)}</div>
  <section class="grid g4">
    <div class="card tight kpi"><div class="label">Źródło</div><div class="value" style="font-size:17px">${esc(t.fileName)}</div><div class="sub">${esc(ctx.state.project.files.find(f => f.id === t.fileId)?.source || 'bez grupy')} · ${esc(t.sheet)}</div></div>
    <div class="card tight kpi"><div class="label">Rekordy × kolumny</div><div class="value">${fmtInt(t.rowCount)} × ${t.colCount}</div><div class="sub">${t.duplicates.duplicateRows ? `${fmtInt(t.duplicates.duplicateRows)} pełnych duplikatów` : 'bez pełnych duplikatów'}</div></div>
    <div class="card tight kpi"><div class="label">Rola tabeli</div><div class="value" style="font-size:20px">${roleChip(s.role)} <span class="small">${esc(s.subtype)}</span></div><div class="sub">${confBadge(s.roleConfidence)}</div></div>
    <div class="card tight kpi"><div class="label">Jakość tabeli</div><div class="value">${scoreHtml(q.score)}</div><div class="sub">${q.issues} problemów</div></div>
  </section>
  ${sampledAny ? `<p class="chip chip-warn" style="white-space:normal">Duża tabela: część statystyk liczona na próbce (grain: ${fmtInt(t.grain.rowsChecked)} wierszy; liczba unikalnych do ${fmtInt(200000)} wartości). Mediana z próbki do 10 000 wartości.</p>` : ''}
  <p class="small muted">Rola tabeli: ${esc(s.roleReasons.join('; '))}. Klucz główny: ${esc(s.pkCol || 'brak pojedynczej kolumny')}.</p>
  <div class="tbl-wrap" style="max-height:70vh"><table class="tbl" id="profTbl"><thead><tr>
    <th>Kolumna</th><th>Rozpoznany typ</th><th>Sugerowany typ</th><th class="n">% pustych</th><th class="n">Unikalne</th><th class="n">% unikalności</th><th>Min</th><th>Max</th><th>Najczęstsze wartości</th><th>Błędy i niespójności</th><th>Rola / znaczenie</th><th>Cechy</th><th class="n">Jakość</th>
  </tr></thead><tbody>${t.columns.map((c, i) => { const k = s.concepts[i]; const [mn, mx] = minmax(c); return `<tr data-col="${i}" style="cursor:pointer">
    <td><strong>${esc(c.name)}</strong></td><td>${esc(TYPE_LABEL[c.detected] || c.detected)}${c.mismatches ? ` <span class="chip chip-warn">${fmtPct(c.mismatches / Math.max(1, c.nonNull))} innych</span>` : ''}</td><td>${esc(PBI_TYPE[suggestType(c, k)])}</td>
    <td class="n">${fmtPct(c.nullPct)}</td><td class="n">${c.distinctCapped ? '≥ ' : ''}${fmtInt(c.distinct)}</td><td class="n">${fmtPct(c.uniquePct)}</td>
    <td class="num">${esc(mn)}</td><td class="num">${esc(mx)}</td>
    <td>${c.top.slice(0, 3).map(x => `${esc(String(x.value).slice(0, 22))} <span class="muted num">(${fmtInt(x.count)})</span>`).join('<br>')}</td>
    <td class="small">${esc(issues(c))}</td><td class="small">${esc(k.role)}${k.entity ? ' · ' + esc(k.entity) : ''}<br>${confBadge(k.conf)}</td><td>${flags(c, k, t, D)}</td><td class="n">${scoreHtml(cq[i].score)}</td></tr>`; }).join('')}</tbody></table></div>
  <section class="card" id="colDetail"><p class="muted">Wybierz kolumnę w tabeli, aby zobaczyć szczegóły i uzasadnienie oceny.</p></section>`;
}
function detail(D, t, i) {
  const c = t.columns[i], k = D.sem[t.id].concepts[i], q = D.quality.columns[t.id][i];
  const maxTop = Math.max(1, ...c.top.map(x => x.count));
  return `<div class="card-head"><h2>${esc(c.name)}</h2>${scoreHtml(q.score)}</div>
  <div class="grid g2"><div><h3 style="margin-bottom:8px">Uzasadnienie oceny jakości</h3><ul class="list notes">${q.notes.map(n => `<li><span class="sev ${n.sev}"></span><span>${esc(n.txt)}${n.pts ? ` <span class="muted num">−${n.pts}</span>` : ''}</span></li>`).join('')}</ul>
  <h3 style="margin:16px 0 8px">Znaczenie</h3><p>${esc(k.role)} ${confBadge(k.conf)}</p><p class="small muted">${esc(k.reasons.join('; '))}</p>
  ${c.pii && c.pii.length ? `<h3 style="margin:16px 0 8px">Dane osobowe</h3><ul class="list notes">${c.pii.map(p => `<li><span class="sev bad"></span>${esc(p.kind)} — ${esc(p.basis)}${p.share != null ? ` (${fmtPct(p.share)} próbki)` : ''}</li>`).join('')}</ul>` : ''}
  <dl class="kv" style="margin-top:16px"><dt>Wartości niepuste</dt><dd class="num">${fmtInt(c.nonNull)} z ${fmtInt(c.rows)}</dd>${c.numMin != null ? `<dt>Suma</dt><dd class="num">${fmtNum(c.sum)}</dd><dt>Średnia / mediana</dt><dd class="num">${fmtNum(c.mean)} / ${fmtNum(c.median)}${c.sampledMedian ? ' (próbka)' : ''}</dd><dt>Wartości ujemne</dt><dd class="num">${fmtInt(c.negatives)}</dd>` : ''}${c.dateMin ? `<dt>Zakres dat</dt><dd>${esc(c.dateMin)} – ${esc(c.dateMax)}</dd><dt>Daty 1. dnia miesiąca</dt><dd>${fmtPct(c.monthStartShare)}</dd>` : ''}${c.lenMax ? `<dt>Długość tekstu</dt><dd class="num">śr. ${fmtNum(c.lenAvg)}, maks. ${fmtInt(c.lenMax)}</dd>` : ''}<dt>Typy wartości</dt><dd class="small">${Object.entries(c.typeCounts).filter(([, v]) => v).map(([kk, v]) => `${esc(TYPE_LABEL[kk] || kk)}: ${fmtInt(v)}`).join(' · ')}</dd>${c.errorExamples.length ? `<dt>Przykłady błędów</dt><dd class="small">${c.errorExamples.map(e => `wiersz ${e.row}: „${esc(e.value)}”`).join('; ')}</dd>` : ''}${c.dupKeyExamples.length && c.uniquePct > 0.9 ? `<dt>Powtarzające się wartości</dt><dd class="small">${c.dupKeyExamples.map(e => `„${esc(e.value)}” × ${e.count}`).join(', ')}</dd>` : ''}</dl></div>
  <div><h3 style="margin-bottom:8px">Najczęstsze wartości</h3><div class="stack">${c.top.map(x => `<div><div class="row" style="justify-content:space-between"><span class="small" style="overflow-wrap:anywhere">${esc(x.value)}</span><span class="small muted num">${fmtInt(x.count)}</span></div><div class="meter"><i style="width:${x.count / maxTop * 100}%"></i></div></div>`).join('') || '<p class="muted">Brak</p>'}</div></div></div>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  const p = root.querySelector('#tablePick'); if (p) p.addEventListener('change', () => { ctx.state.ui.profileTable = p.value; ctx.rerender(); });
  const D = ctx.D; if (!D) return;
  const t = D.tables.find(x => x.id === (root.querySelector('#tablePick') || {}).value) || D.tables[0];
  root.querySelectorAll('#profTbl tbody tr').forEach(tr => tr.addEventListener('click', () => {
    root.querySelectorAll('#profTbl tbody tr').forEach(x => x.classList.remove('sel')); tr.classList.add('sel');
    const box = root.querySelector('#colDetail'); box.innerHTML = detail(D, t, +tr.dataset.col); box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));
}
