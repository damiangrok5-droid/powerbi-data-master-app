import { esc, icon, fmtInt, kindTag, pl } from '../util.js';
import { head, wireCommon } from './_common.js';
const STEPS = ['Profilowanie danych', 'Ocena jakości', 'Relacje i zależności', 'Poziom szczegółowości', 'Centralny model danych', 'Transformacje', 'Logika Power Query', 'Model semantyczny', 'Miary DAX', 'Instrukcja wdrożenia'];
function schematic() {
  return `<svg viewBox="0 0 420 260" role="img" aria-label="Schemat: tabela faktów w środku połączona relacjami jeden-do-wielu z czterema wymiarami" style="width:100%;height:auto">
    <g font-family="var(--mono)" font-size="11" fill="var(--text-2)">
      ${[[40, 30, 'Dim Kalendarz'], [290, 30, 'Dim Klient'], [40, 190, 'Dim Produkt'], [290, 190, 'Dim Region']].map(([x, y, n]) => `<rect x="${x}" y="${y}" width="100" height="40" rx="8" fill="var(--card)" stroke="var(--sep-strong)"/><rect x="${x}" y="${y}" width="4" height="40" rx="2" fill="var(--ok)"/><text x="${x + 14}" y="${y + 24}" fill="var(--text)" font-family="var(--font)" font-size="12">${n}</text>`).join('')}
      <rect x="160" y="105" width="110" height="50" rx="8" fill="var(--card)" stroke="var(--accent)" stroke-width="1.5"/><rect x="160" y="105" width="4" height="50" rx="2" fill="var(--accent)"/><text x="176" y="135" fill="var(--text)" font-family="var(--font)" font-size="13" font-weight="600">Fakt</text>
      <path d="M140 55 C170 60 180 80 190 105 M290 55 C260 60 250 80 240 105 M140 205 C170 200 180 180 190 155 M290 205 C260 200 250 180 240 155" fill="none" stroke="var(--text-3)" stroke-width="1.5"/>
      <text x="146" y="50">1</text><text x="180" y="100">*</text><text x="276" y="50">1</text><text x="244" y="100">*</text><text x="146" y="222">1</text><text x="180" y="172">*</text><text x="276" y="222">1</text><text x="244" y="172">*</text>
    </g></svg>`;
}
function gauge(v) {
  const r = 70, c = 2 * Math.PI * r, off = c * (1 - v / 100);
  return `<svg class="gauge" viewBox="0 0 180 180" role="img" aria-label="Gotowość danych do Power BI: ${v} na 100"><circle class="track" cx="90" cy="90" r="${r}" fill="none" stroke-width="14"/><circle class="val" cx="90" cy="90" r="${r}" fill="none" stroke-width="14" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 90 90)"/><text x="90" y="92" text-anchor="middle" font-size="40" font-weight="500" class="num">${v}</text><text x="90" y="116" text-anchor="middle" font-size="12" fill="var(--text-2)">na 100</text></svg>`;
}
export function render(ctx) {
  const D = ctx.D;
  if (!D) {
    const files = ctx.state.project.files.length;
    return `<section class="hero-empty">
      <div><h1>Model danych Power BI z Twoich plików</h1>
        <p class="lead">Wgraj eksporty z różnych systemów. Aplikacja sprofiluje dane, oceni ich jakość, znajdzie klucze, relacje i poziom szczegółowości, a potem zaproponuje schemat gwiazdy, kod Power Query, miary DAX i plan wdrożenia.</p>
        <div class="row" style="margin-top:20px">${files ? `<button class="btn btn-primary" data-act="analyze">${icon('refresh')}Analizuj ${pl(files, 'plik', 'pliki', 'plików')}</button><a class="btn" href="#/import">Import danych</a>` : `<a class="btn btn-primary" href="#/import">${icon('upload')}Importuj pliki</a><button class="btn" data-act="demo">Dane demonstracyjne</button>`}</div>
        <p class="small muted" style="margin-top:12px">${icon('lock', 14)} Pliki są przetwarzane lokalnie w tej przeglądarce. Nic nie jest wysyłane na serwer.</p>
      </div>
      <div class="preview-model">${schematic()}<p class="small muted" style="padding:0 8px 4px">Schemat poglądowy — rzeczywisty model powstanie z Twoich danych.</p></div>
    </section>
    <section class="card"><div class="card-head"><h2>Proces</h2><p>Każdy krok ma osobną sekcję w menu</p></div><ol class="steps-flow" style="padding:0;margin:0">${STEPS.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>
    <section class="card"><div class="card-head"><h2>Jak czytać wyniki</h2></div><div class="legend">${kindTag('fakt')} policzone z danych ${kindTag('zalozenie')} przyjęte bez potwierdzenia ${kindTag('rekomendacja')} propozycja do akceptacji ${kindTag('decyzja')} wymaga Twojej odpowiedzi</div></section>`;
  }
  const k = D.kpi;
  const crit = D.questions.filter(q => q.critical && !q.answer).slice(0, 5);
  const topRisks = D.risks.filter(r => r.severity === 'wysokie').slice(0, 5);
  const kp = (label, value, sub, href) => `<a class="card tight kpi" href="${href}" style="text-decoration:none;color:inherit"><div class="label">${esc(label)}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</a>`;
  return `${head('Dashboard', `${esc(ctx.state.project.name)} · analiza z ${new Date(ctx.state.project.analysis.analyzedAt).toLocaleString('pl-PL')}`, `<button class="btn" data-act="analyze">${icon('refresh')}Przelicz analizę</button>`)}
  <div class="legend">${kindTag('fakt')} liczby na tej stronie są policzone z danych · gotowość to ${kindTag('rekomendacja')} wskaźnik ważony</div>
  ${(() => { const st = D.tables.filter(t => t.grain.sampled || t.duplicates.sampled || t.columns.some(c => c.distinctCapped)); return st.length ? `<p class="chip chip-warn" style="white-space:normal">Próbkowanie: w ${st.length === 1 ? 'tabeli' : 'tabelach'} ${esc(st.map(t => t.fileName).join(', '))} część statystyk (grain, duplikaty, liczba unikalnych) policzono na próbce — szczegóły w Profilowaniu.</p>` : ''; })()}
  <section class="split">
    <div class="card"><div class="card-head"><h2>Gotowość danych do Power BI</h2><p>Składowe wskaźnika i ich wagi</p></div>
      <div class="gauge-wrap">${gauge(k.readiness)}<div class="parts">${k.readinessParts.map(p => { const v = Math.round(Math.max(0, Math.min(100, p.value))); const c = v >= 85 ? 'ok' : v >= 65 ? 'warn' : 'bad'; return `<div class="p-row"><span>${esc(p.name)} <span class="muted">· waga ${Math.round(p.weight * 100)}%</span></span><span class="num">${v}</span><div class="meter ${c}"><i style="width:${v}%"></i></div><span class="small muted" style="grid-column:1/-1">${esc(p.basis)}</span></div>`; }).join('')}</div></div>
    </div>
    <div class="card"><div class="card-head"><h2>Do decyzji</h2><a href="#/questions" class="small">Wszystkie pytania</a></div>
      ${crit.length ? `<ul class="list">${crit.map(q => `<li><span class="sev bad"></span><a href="#/questions" style="color:var(--text)">${esc(q.text)}</a></li>`).join('')}</ul>` : '<p class="muted">Brak otwartych pytań krytycznych.</p>'}
      <p class="small muted" style="margin-top:12px">${fmtInt(k.decisionsNeeded)} decyzji łącznie: ${fmtInt(k.openQuestions)} pytań i ${fmtInt(k.pendingMaps)} mapowań do potwierdzenia.</p>
    </div>
  </section>
  <section class="grid g4">
    ${kp('Źródła', fmtInt(k.sources), 'grupy źródeł danych', '#/sources')}
    ${kp('Tabele', fmtInt(k.tables), pl(ctx.state.project.files.length, 'plik', 'pliki', 'plików'), '#/sources')}
    ${kp('Rekordy', fmtInt(k.records), 'wiersze po imporcie', '#/preview')}
    ${kp('Kolumny', fmtInt(k.columns), 'we wszystkich tabelach', '#/profiling')}
    ${kp('Relacje', fmtInt(k.relations), `aktywne: ${fmtInt(D.model.relationships.filter(r => r.active).length)}`, '#/relations')}
    ${kp('Problemy jakości', fmtInt(k.qualityIssues), 'w kolumnach i tabelach', '#/quality')}
    ${kp('Potencjalne duplikaty', fmtInt(k.duplicates), `${fmtInt(k.dupRows)} wierszy + ${fmtInt(k.dupKeys)} kluczy wymiarów`, '#/quality')}
    ${kp('Decyzje użytkownika', fmtInt(k.decisionsNeeded), 'pytania i mapowania', '#/questions')}
  </section>
  <section class="split">
    <div class="card"><div class="card-head"><h2>Najważniejsze ryzyka</h2><a class="small" href="#/grain">Wszystkie ryzyka</a></div>
      ${topRisks.length ? topRisks.map(r => `<div class="card-mini risk ${r.severity}" style="margin-bottom:8px"><h4>${esc(r.category)} <span class="chip">${esc(r.tables.join(' · '))}</span></h4><p>${esc(r.example)}</p><p class="fix">${kindTag('rekomendacja')} ${esc(r.fix)}</p></div>`).join('') : '<p class="muted">Nie wykryto ryzyk o wysokim znaczeniu.</p>'}
    </div>
    <div class="card"><div class="card-head"><h2>Model</h2><a class="small" href="#/diagram">Diagram</a></div>
      <dl class="kv"><dt>Schemat</dt><dd>${esc(D.model.schema)}</dd><dt>Fakty</dt><dd>${esc(D.model.targets.filter(t => t.kind === 'fakt').map(t => t.name).join(', ') || '—')}</dd><dt>Wymiary</dt><dd>${esc(D.model.targets.filter(t => ['wymiar', 'kalendarz', 'slownik'].includes(t.kind)).map(t => t.name).join(', ') || '—')}</dd><dt>Architektura</dt><dd>Wariant ${D.arch.recommended} ${kindTag('rekomendacja')}</dd><dt>Miary DAX</dt><dd>${fmtInt(D.dax.measures.length)}</dd></dl>
    </div>
  </section>`;
}
export function mount(root, ctx) { wireCommon(root, ctx); }
