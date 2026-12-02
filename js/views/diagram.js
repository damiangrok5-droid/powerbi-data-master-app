// Interaktywny diagram modelu (SVG): przeciąganie tabel, wybór i edycja relacji, dodawanie/usuwanie, przeliczenie.
import { esc, icon, kindTag, confBadge } from '../util.js';
import { head, needData, wireCommon } from './_common.js';
import { emit } from '../state.js';
const W = 220, HDR = 32, LINE = 18;
const COLOR = { fakt: 'var(--accent)', wymiar: 'var(--ok)', kalendarz: 'var(--info)', slownik: 'var(--text-3)', pomost: 'var(--warn)', mapujaca: 'var(--warn)', techniczna: 'var(--text-3)', agregacyjna: 'var(--text-3)' };
function nodeLines(t, rels) {
  const keys = []; if (t.pk) keys.push(['PK', t.pk]);
  for (const fk of [...new Set(rels.filter(r => r.to.table === t.name).map(r => r.to.column))]) keys.push(['FK', fk]);
  const others = t.columns.filter(c => !c.drop && c.name !== t.pk && !keys.some(k => k[1] === c.name));
  const meas = others.filter(c => c.role === 'miara').slice(0, 3).map(c => ['Σ', c.name]);
  const rest = others.length - meas.length;
  return { keys, meas, rest };
}
function layout(M, saved) {
  const pos = {}; const depth = {};
  const tables = M.targets.filter(t => t.kind !== 'techniczna');
  const act = M.relationships.filter(r => r.active);
  const d = (n, seen = new Set()) => { if (depth[n] != null) return depth[n]; if (seen.has(n)) return 0; seen.add(n); const parents = act.filter(r => r.to.table === n).map(r => r.from.table); const v = parents.length ? 1 + Math.max(...parents.map(p => d(p, seen))) : 0; depth[n] = v; return v; };
  tables.forEach(t => d(t.name));
  const maxD = Math.max(0, ...tables.filter(t => t.kind === 'fakt').map(t => depth[t.name]));
  for (const t of tables) if (t.kind === 'fakt') depth[t.name] = maxD;
  const cols = {}; for (const t of tables) (cols[depth[t.name]] = cols[depth[t.name]] || []).push(t);
  Object.entries(cols).forEach(([dd, ts]) => { let y = 20; ts.forEach(t => { const nl = nodeLines(t, M.relationships); const h = HDR + (nl.keys.length + nl.meas.length + (nl.rest > 0 ? 1 : 0)) * LINE + 12; pos[t.name] = saved[t.name] || { x: 110 + (+dd) * 300, y }; y += h + 28; }); });
  return { pos, tables };
}
function nodeSvg(t, p, M, sel, issues) {
  const nl = nodeLines(t, M.relationships); const lines = [...nl.keys, ...nl.meas];
  const h = HDR + (lines.length + (nl.rest > 0 ? 1 : 0)) * LINE + 12;
  return `<g class="dg-node${sel ? ' sel' : ''}" data-node="${esc(t.name)}" transform="translate(${p.x},${p.y})" tabindex="0" role="button" aria-label="Tabela ${esc(t.name)}">
    <rect class="box" width="${W}" height="${h}" rx="10"/><rect class="hdr" width="5" height="${h}" rx="2.5" fill="${COLOR[t.kind] || 'var(--text-3)'}"/>
    <text class="t" x="16" y="21">${esc(t.name.length > 26 ? t.name.slice(0, 25) + '…' : t.name)}</text>
    <text class="sub" x="${W - 10}" y="21" text-anchor="end">${esc(t.kind === 'fakt' ? 'fakt' : t.kind === 'kalendarz' ? 'kalendarz' : t.derived ? 'wywiedz.' : t.kind)}</text>
    ${issues ? `<circle cx="${W - 8}" cy="8" r="5" fill="var(--warn)"><title>${esc(issues)}</title></circle>` : ''}
    <line x1="10" x2="${W - 10}" y1="${HDR}" y2="${HDR}" stroke="var(--sep)"/>
    ${lines.map((l, i) => `<text class="k" x="16" y="${HDR + 16 + i * LINE}">${esc(l[0])}</text><text x="44" y="${HDR + 16 + i * LINE}">${esc(String(l[1]).slice(0, 24))}</text>`).join('')}
    ${nl.rest > 0 ? `<text class="sub" x="44" y="${HDR + 16 + lines.length * LINE}">+ ${nl.rest} kolumn</text>` : ''}
  </g>`;
}
function boxH(t, M) { const nl = nodeLines(t, M.relationships); return HDR + (nl.keys.length + nl.meas.length + (nl.rest > 0 ? 1 : 0)) * LINE + 12; }
function edgeSvg(r, i, pos, M, sel) {
  const ft = M.targets.find(t => t.name === r.from.table), tt = M.targets.find(t => t.name === r.to.table);
  const a = pos[r.from.table], b = pos[r.to.table]; if (!a || !b || !ft || !tt) return '';
  const ah = boxH(ft, M), bh = boxH(tt, M);
  const sameCol = Math.abs(a.x - b.x) < W * 0.8;
  const leftToRight = sameCol ? false : a.x + W / 2 <= b.x + W / 2;
  const x1 = sameCol ? a.x : leftToRight ? a.x + W : a.x, y1 = a.y + Math.min(ah - 10, HDR + 10);
  const x2 = sameCol ? b.x : leftToRight ? b.x : b.x + W, y2 = b.y + Math.min(bh - 10, HDR + 10);
  const dx = sameCol ? -Math.min(90, 30 + Math.abs(y2 - y1) / 6) : Math.max(40, Math.abs(x2 - x1) / 2) * (leftToRight ? 1 : -1);
  const d = sameCol ? `M${x1},${y1} C${x1 + dx},${y1} ${x2 + dx},${y2} ${x2},${y2}` : `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
  const mx = sameCol ? x1 + dx * 0.75 : (x1 + x2) / 2, my = (y1 + y2) / 2; const ang = sameCol ? (y2 > y1 ? 90 : -90) : Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  const c1 = r.cardinality === '*:*' ? '*' : '1', c2 = r.cardinality === '1:1' ? '1' : '*';
  const risky = r.risk || r.cardinality === '*:*' || r.direction === 'both';
  const arrow = (rot) => `<path class="arrow" d="M-6,-5 L4,0 L-6,5 z" transform="translate(${mx},${my}) rotate(${rot})"/>`;
  return `<g class="dg-edge${r.active ? '' : ' inactive'}${risky ? ' risk' : ''}${sel ? ' sel' : ''}" data-edge="${i}"><path d="${d}"/><path class="hit" d="${d}"><title>${esc(r.from.table + '[' + r.from.column + '] → ' + r.to.table + '[' + r.to.column + ']')}</title></path>
    <text x="${x1 + (leftToRight ? 8 : -14)}" y="${y1 - 6}">${c1}</text><text x="${x2 + (leftToRight ? -14 : sameCol ? -14 : 8)}" y="${y2 - 6}">${c2}</text>
    ${arrow(leftToRight ? ang : ang)}${r.direction === 'both' ? `<g transform="translate(${-14 * Math.cos(ang * Math.PI / 180)},${-14 * Math.sin(ang * Math.PI / 180)})">${arrow(ang + 180)}</g>` : ''}</g>`;
}
function issuesFor(t, D) {
  const out = [];
  if (t.sourceId) { const q = D.quality.tables[t.sourceId]; if (q && q.score < 85) out.push('jakość ' + q.score); }
  const rr = D.model.relationships.filter(r => (r.from.table === t.name || r.to.table === t.name) && (r.risk || r.cardinality === '*:*'));
  if (rr.length) out.push(rr.length + ' relacji z ryzykiem');
  return out.join('; ');
}
export function render(ctx) {
  const nd = needData(ctx, 'diagram'); if (nd) return head('Diagram modelu', '') + nd;
  const D = ctx.D; const M = D.model; const saved = ctx.state.project.overrides.diagramPos || {};
  const { pos, tables } = layout(M, saved);
  const selE = ctx.state.ui.selectedEdge;
  const maxX = Math.max(800, ...Object.values(pos).map(p => p.x + W + 40)), maxY = Math.max(500, ...tables.map(t => pos[t.name].y + boxH(t, M) + 40));
  const vb = ctx.state.ui.viewBox || [0, 0, maxX, maxY];
  return `${head('Diagram modelu', `Przeciągnij tabele, kliknij relację, aby ją zmienić lub usunąć, albo dodaj nową. Po każdej zmianie rekomendacje (ryzyka, miary, plan) przeliczają się automatycznie.`, `<button class="btn" id="addRel">${icon('plus')}Dodaj relację</button>${M.userEdited ? `<button class="btn" id="resetRel">${icon('refresh')}Przywróć automatyczne</button>` : ''}`)}
  <div class="pill-legend"><span><i class="sw" style="background:var(--accent)"></i>fakt</span><span><i class="sw" style="background:var(--ok)"></i>wymiar</span><span><i class="sw" style="background:var(--info)"></i>kalendarz</span><span><i class="sw" style="background:var(--warn)"></i>pomost / mapująca</span><span class="mono">1 ─ *</span> kardynalność <span>▶ kierunek filtrowania</span><span>- - - nieaktywna</span><span style="color:var(--warn-text)">pomarańczowa: ryzyko</span><span class="muted">przeciągnij tło, aby przesunąć widok</span>${M.userEdited ? '<span class="chip chip-info">relacje zmienione ręcznie</span>' : ''}</div>
  <div class="diagram-wrap" id="dgWrap"><svg id="dg" viewBox="${vb.join(' ')}" preserveAspectRatio="xMinYMin meet" role="img" aria-label="Diagram modelu: ${tables.length} tabel, ${M.relationships.length} relacji">
    <g id="edges">${M.relationships.map((r, i) => edgeSvg(r, i, pos, M, selE === i)).join('')}</g>
    <g id="nodes">${tables.map(t => nodeSvg(t, pos[t.name], M, false, issuesFor(t, D))).join('')}</g>
  </svg><div class="diagram-tools glass"><button class="icon-btn" id="zIn" aria-label="Powiększ">${icon('zoom-in')}</button><button class="icon-btn" id="zOut" aria-label="Pomniejsz">${icon('zoom-out')}</button><button class="icon-btn" id="zFit" aria-label="Dopasuj widok">${icon('fit')}</button><button class="icon-btn" id="autoLayout" aria-label="Ułóż automatycznie">${icon('refresh')}</button></div></div>
  <section class="card" id="edgePanel">${selE != null && M.relationships[selE] ? edgeForm(M, M.relationships[selE], selE) : '<p class="muted">Kliknij linię relacji, aby zobaczyć szczegóły i ją edytować.</p>'}</section>
  <section class="card"><div class="card-head"><h2>Tabele pomostowe i potencjalne problemy</h2></div>
    <ul class="list notes">${M.targets.filter(t => t.kind === 'pomost').map(t => `<li><span class="sev warn"></span>${esc(t.name)} — tabela pomostowa</li>`).join('')}${D.risks.filter(r => r.severity === 'wysokie').slice(0, 8).map(r => `<li><span class="sev bad"></span><span><strong>${esc(r.category)}</strong>: ${esc(r.example)}</span></li>`).join('') || '<li class="muted">Brak problemów o wysokim znaczeniu.</li>'}</ul></section>`;
}
function colOptions(M, table, sel) { const t = M.targets.find(x => x.name === table); const cols = t ? [...new Set([t.pk, ...t.columns.filter(c => !c.drop).map(c => c.name)].filter(Boolean))] : []; if (sel && !cols.includes(sel)) cols.unshift(sel); return cols.map(c => `<option${c === sel ? ' selected' : ''}>${esc(c)}</option>`).join(''); }
function edgeForm(M, r, i) {
  const tabs = M.targets.filter(t => t.kind !== 'techniczna').map(t => t.name);
  const warn = [];
  if (r.cardinality === '*:*') warn.push('Relacja wiele-do-wielu: ryzyko błędnych sum. Zalecany wspólny wymiar lub tabela pomostowa.');
  if (r.direction === 'both') warn.push('Filtrowanie dwukierunkowe: ryzyko niejednoznaczności i spadku wydajności. Użyj tylko z uzasadnieniem.');
  if (!r.active) warn.push('Relacja nieaktywna: działa tylko w miarach z USERELATIONSHIP.');
  return `<div class="card-head"><h2>${i === -1 ? 'Nowa relacja' : 'Relacja'}</h2>${r.confidence ? confBadge(r.confidence) : ''}</div>
  ${r.reason ? `<p class="small muted">${(r.origin === 'użytkownik' ? '<span class="chip chip-info">ustawione przez Ciebie</span>' : kindTag('rekomendacja'))} ${esc(r.reason)}</p>` : ''}${r.risk ? `<p class="small" style="color:var(--warn-text)">${esc(r.risk)}</p>` : ''}
  <form id="edgeForm" class="form-grid" style="margin-top:12px">
    <label class="field"><span>Tabela nadrzędna (strona „1”)</span><select class="input" name="ft">${tabs.map(t => `<option${t === r.from.table ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="field"><span>Kolumna</span><select class="input" name="fc">${colOptions(M, r.from.table, r.from.column)}</select></label>
    <label class="field"><span>Tabela podrzędna (strona „wiele”)</span><select class="input" name="tt">${tabs.map(t => `<option${t === r.to.table ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="field"><span>Kolumna</span><select class="input" name="tc">${colOptions(M, r.to.table, r.to.column)}</select></label>
    <label class="field"><span>Kardynalność</span><select class="input" name="card">${['1:*', '1:1', '*:*'].map(c => `<option${c === r.cardinality ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
    <label class="field"><span>Kierunek filtrowania</span><select class="input" name="dir"><option value="single"${r.direction !== 'both' ? ' selected' : ''}>jednokierunkowy</option><option value="both"${r.direction === 'both' ? ' selected' : ''}>dwukierunkowy</option></select></label>
    <label class="field"><span>Aktywna</span><select class="input" name="active"><option value="1"${r.active ? ' selected' : ''}>tak</option><option value="0"${!r.active ? ' selected' : ''}>nie</option></select></label>
  </form>
  ${warn.length ? `<ul class="list notes" style="margin-top:12px">${warn.map(w => `<li><span class="sev warn"></span>${esc(w)}</li>`).join('')}</ul>` : ''}
  <div class="row" style="margin-top:12px"><button class="btn btn-primary" id="saveEdge" data-i="${i}">${icon('check')}Zapisz i przelicz</button>${i >= 0 ? `<button class="btn btn-danger" id="delEdge" data-i="${i}">${icon('trash')}Usuń relację</button>` : ''}<button class="btn btn-ghost" id="cancelEdge">Anuluj</button></div>`;
}
export function mount(root, ctx) {
  wireCommon(root, ctx);
  const D = ctx.D; if (!D) return; const M = D.model; const ov = ctx.state.project.overrides;
  const svg = root.querySelector('#dg'); const saved = ov.diagramPos = ov.diagramPos || {};
  const wrap = root.querySelector('#dgWrap');
  if (!ctx.state.ui.viewBox && wrap.clientWidth < 640) { const w = 440, h = Math.round(w * wrap.clientHeight / Math.max(1, wrap.clientWidth)); svg.setAttribute("viewBox", `70 0 ${w} ${h}`); }
  const { pos } = layout(M, saved);
  const pt = (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  let drag = null, pan = null;
  svg.addEventListener('pointerdown', (e) => {
    const n = e.target.closest('[data-node]');
    if (n) { const p = pt(e); const name = n.dataset.node; drag = { name, n, ox: p.x - pos[name].x, oy: p.y - pos[name].y, moved: false }; svg.setPointerCapture(e.pointerId); return; }
    if (!e.target.closest('[data-edge]')) { pan = { x: e.clientX, y: e.clientY, vb: svg.getAttribute('viewBox').split(' ').map(Number) }; svg.setPointerCapture(e.pointerId); }
  });
  svg.addEventListener('pointermove', (e) => {
    if (drag) { const p = pt(e); pos[drag.name] = { x: Math.round(p.x - drag.ox), y: Math.round(p.y - drag.oy) }; drag.n.setAttribute('transform', `translate(${pos[drag.name].x},${pos[drag.name].y})`); drag.moved = true; root.querySelector('#edges').innerHTML = M.relationships.map((r, i) => edgeSvg(r, i, pos, M, ctx.state.ui.selectedEdge === i)).join(''); }
    else if (pan) { const r = svg.getBoundingClientRect(); const s = pan.vb[2] / r.width; const vb = [pan.vb[0] - (e.clientX - pan.x) * s, pan.vb[1] - (e.clientY - pan.y) * s, pan.vb[2], pan.vb[3]]; svg.setAttribute('viewBox', vb.join(' ')); ctx.state.ui.viewBox = vb; }
  });
  const end = () => { if (drag && drag.moved) { saved[drag.name] = pos[drag.name]; emit('diagram'); } drag = null; pan = null; };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  svg.addEventListener('click', (e) => { const ed = e.target.closest('[data-edge]'); if (ed) { ctx.state.ui.selectedEdge = +ed.dataset.edge; ctx.rerender(); setTimeout(() => root.querySelector('#edgePanel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50); } });
  const zoom = (f) => { const vb = svg.getAttribute('viewBox').split(' ').map(Number); const cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] / 2; const nv = [cx - vb[2] * f / 2, cy - vb[3] * f / 2, vb[2] * f, vb[3] * f]; svg.setAttribute('viewBox', nv.join(' ')); ctx.state.ui.viewBox = nv; };
  root.querySelector('#zIn').addEventListener('click', () => zoom(0.8)); root.querySelector('#zOut').addEventListener('click', () => zoom(1.25));
  root.querySelector('#zFit').addEventListener('click', () => { ctx.state.ui.viewBox = null; ctx.rerender(); });
  root.querySelector('#autoLayout').addEventListener('click', () => { ov.diagramPos = {}; ctx.state.ui.viewBox = null; emit('diagram'); ctx.rerender(); });
  svg.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  const commitRels = (list, msg) => { ov.relationships = list.map(r => Object.assign({}, r)); ctx.state.ui.selectedEdge = null; ctx.recompute(); emit('relationships'); ctx.rerender(); ctx.toast(msg); };
  const panel = root.querySelector('#edgePanel');
  const wireForm = (i) => {
    const f = panel.querySelector('#edgeForm'); if (!f) return;
    ['ft', 'tt'].forEach(n => f[n].addEventListener('change', () => { const c = n === 'ft' ? 'fc' : 'tc'; f[c].innerHTML = colOptions(M, f[n].value, null); }));
    panel.querySelector('#saveEdge').addEventListener('click', () => {
      const r = { from: { table: f.ft.value, column: f.fc.value }, to: { table: f.tt.value, column: f.tc.value }, cardinality: f.card.value, direction: f.dir.value, active: f.active.value === '1', origin: 'użytkownik', reason: 'ustawione ręcznie na diagramie', risk: '' };
      if (r.from.table === r.to.table) { ctx.toast('Wybierz dwie różne tabele'); return; }
      const list = M.relationships.map(x => Object.assign({}, x));
      if (i >= 0) { r.id = list[i].id; r.confidence = list[i].confidence; list[i] = Object.assign({}, list[i], r); } else { r.id = 'u_' + Date.now(); list.push(r); }
      commitRels(list, 'Zapisano relację i przeliczono rekomendacje');
    });
    const del = panel.querySelector('#delEdge'); if (del) del.addEventListener('click', () => { const list = M.relationships.filter((_, k) => k !== i); commitRels(list, 'Usunięto relację'); });
    panel.querySelector('#cancelEdge').addEventListener('click', () => { ctx.state.ui.selectedEdge = null; ctx.rerender(); });
  };
  if (ctx.state.ui.selectedEdge != null) wireForm(ctx.state.ui.selectedEdge);
  root.querySelector('#addRel').addEventListener('click', () => {
    const tabs = M.targets.filter(t => t.kind !== 'techniczna');
    const dim = tabs.find(t => t.kind !== 'fakt') || tabs[0], fact = tabs.find(t => t.kind === 'fakt') || tabs[1] || tabs[0];
    panel.innerHTML = edgeForm(M, { from: { table: dim.name, column: dim.pk || '' }, to: { table: fact.name, column: '' }, cardinality: '1:*', direction: 'single', active: true }, -1);
    wireForm(-1); panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  const rr = root.querySelector('#resetRel'); if (rr) rr.addEventListener('click', () => { ov.relationships = null; ctx.state.ui.selectedEdge = null; ctx.recompute(); emit('relationships'); ctx.rerender(); ctx.toast('Przywrócono relacje automatyczne'); });
}
