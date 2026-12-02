import sys, json, time, os, zipfile
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/'
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.environ.get('SHOTS', os.path.join(HERE, 'zrzuty'))
os.makedirs(SHOTS, exist_ok=True)
ROUTES = ['dashboard','import','sources','preview','profiling','quality','mapping','grain','relations','model','diagram','powerquery','dax','performance','architecture','questions','plan','export']
results = []; errors = []
def check(name, cond, info=''):
    results.append((name, bool(cond), info)); print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(info) if info else ''), flush=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width':1440,'height':900}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    ext = []
    pg.on('request', lambda r: ext.append(r.url) if not r.url.startswith(URL.rstrip('/')) and not r.url.startswith(('data:','blob:')) else None)
    pg.goto(URL); pg.wait_for_selector('#view .page-head, #view .hero-empty', timeout=15000)
    check('baner DEMO ukryty bez demo', not pg.is_visible('#demoBanner'))
    check('pusty stan bez danych', 'Brak danych' in pg.inner_text('#view') or 'Dane demonstracyjne' in pg.inner_text('#view'))
    for r in ROUTES[1:]:
        pg.goto(URL + '#/' + r); pg.wait_for_timeout(250)
    check('wszystkie widoki bez danych bez błędów', not errors, errors[:3])
    # demo
    pg.goto(URL + '#/dashboard'); pg.wait_for_timeout(300)
    pg.click('[data-act="demo"] >> nth=0')
    pg.wait_for_selector('.gauge', timeout=60000)
    check('baner DEMO widoczny', pg.is_visible('#demoBanner'))
    txt = pg.inner_text('#view'); check('dashboard KPI', 'Gotowość' in txt, txt[:120].replace('\n',' | '))
    pg.wait_for_timeout(3300); pg.screenshot(path=f'{SHOTS}/dashboard-desktop-light.png', full_page=False)
    pg.goto(URL + '#/diagram'); pg.wait_for_selector('#dg .dg-node'); pg.wait_for_timeout(300); pg.screenshot(path=f'{SHOTS}/diagram-desktop-light.png')
    for r in ROUTES:
        pg.goto(URL + '#/' + r); pg.wait_for_timeout(400)
        t = pg.inner_text('#view'); check('widok ' + r, len(t) > 80 and not errors, (errors[-1] if errors else ''))
    # diagram interactions
    pg.goto(URL + '#/diagram'); pg.wait_for_selector('#dg .dg-node')
    n0 = pg.locator('#dg .dg-node').first; name = n0.get_attribute('data-node'); bb = n0.bounding_box()
    pg.mouse.move(bb['x']+40, bb['y']+12); pg.mouse.down(); pg.mouse.move(bb['x']+140, bb['y']+80, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
    pos = pg.evaluate('() => window.__pbi.state.project.overrides.diagramPos')
    check('przeciąganie tabeli zapisuje pozycję', name in pos, pos.get(name))
    nrel = pg.evaluate('() => window.__pbi.D.model.relationships.length')
    pg.locator('#dg .dg-edge .hit').first.dispatch_event('click'); pg.wait_for_selector('#edgeForm')
    pg.select_option('#edgeForm select[name=dir]', 'both'); pg.click('#saveEdge'); pg.wait_for_timeout(500)
    st = pg.evaluate('() => ({edited: window.__pbi.D.model.userEdited, both: window.__pbi.D.model.relationships.filter(r=>r.direction==="both").length, risks: window.__pbi.D.risks.filter(r=>/dwukierunk/i.test(r.category+r.example)).length})')
    check('edycja relacji (kierunek both) i przeliczenie', st['edited'] and st['both'] >= 1, st)
    pg.locator('#dg .dg-edge .hit').first.dispatch_event('click'); pg.wait_for_selector('#delEdge'); pg.click('#delEdge'); pg.wait_for_timeout(400)
    check('usunięcie relacji', pg.evaluate('() => window.__pbi.D.model.relationships.length') == nrel - 1)
    pg.click('#addRel'); pg.wait_for_selector('#edgeForm')
    tabs = pg.evaluate("() => window.__pbi.D.model.targets.filter(t=>t.kind!=='techniczna').map(t=>t.name)")
    pg.select_option('#edgeForm select[name=ft]', 'Dim Kalendarz'); pg.select_option('#edgeForm select[name=tt]', [t for t in tabs if t.startswith('Fakt Wizyty')][0]); pg.click('#saveEdge'); pg.wait_for_timeout(400)
    check('dodanie relacji', pg.evaluate('() => window.__pbi.D.model.relationships.length') == nrel, pg.evaluate('() => window.__pbi.D.model.relationships.length'))
    pg.click('#resetRel'); pg.wait_for_timeout(400)
    check('przywrócenie relacji automatycznych', not pg.evaluate('() => window.__pbi.D.model.userEdited'))
    # decisions
    pg.goto(URL + '#/questions'); pg.wait_for_selector('[data-q]')
    open0 = pg.evaluate('() => window.__pbi.D.kpi.openQuestions')
    pg.locator('[data-q="q:global:users"] [data-opt]').last.click(); pg.wait_for_timeout(400)
    st = pg.evaluate('() => ({open: window.__pbi.D.kpi.openQuestions, arch: window.__pbi.D.arch.recommended})')
    check('decyzja zapisana i przeliczona (ponad 1000 użytk. → C)', st['open'] == open0 - 1 and st['arch'] == 'C', st)
    # mapping reject
    pg.goto(URL + '#/mapping'); pg.wait_for_selector('[data-map]')
    pg.locator('[data-map] [data-st="odrzucone"]').first.click(); pg.wait_for_timeout(300)
    check('odrzucenie mapowania', 'odrzucone' in json.dumps(pg.evaluate('() => window.__pbi.state.project.overrides.mappings')))
    # role override
    pg.goto(URL + '#/model'); pg.wait_for_selector('[data-role]')
    # exports
    pg.goto(URL + '#/export'); pg.wait_for_selector('[data-exp]')
    outdir = os.path.join(HERE, 'eksporty'); os.makedirs(outdir, exist_ok=True)
    for k in ['xlsx','json','md','html']:
        with pg.expect_download() as d: pg.click(f'[data-exp="{k}"]')
        f = d.value; path = f'{outdir}/{f.suggested_filename}'; f.save_as(path); size = os.path.getsize(path)
        ok = size > 2000
        if k == 'xlsx': ok = ok and zipfile.is_zipfile(path)
        if k == 'json': ok = ok and 'sekcje' in json.load(open(path))
        check('eksport ' + k, ok, f'{f.suggested_filename} {size} B')
    with pg.expect_download() as d: pg.click('#csvGo')
    f = d.value; path = f'{outdir}/{f.suggested_filename}'; f.save_as(path); check('eksport csv', os.path.getsize(path) > 100, f.suggested_filename)
    pg.click('[data-exp="pdf"]'); pg.wait_for_timeout(800); check('PDF (wydruk) bez błędu', not errors, errors[-1:] )
    # persistence
    pg.goto(URL + '#/dashboard'); pg.reload(); pg.wait_for_selector('.gauge', timeout=30000)
    check('projekt przywrócony z IndexedDB po odświeżeniu', pg.evaluate("() => !!window.__pbi.D && window.__pbi.state.project.overrides.decisions['q:global:users'] != null"))
    # dark mode + iphone
    pg.emulate_media(color_scheme='dark'); pg.evaluate("() => { localStorage.setItem('pbi-theme','auto'); document.documentElement.dataset.theme = 'dark'; }")
    pg.evaluate("() => { window.__pbi.state.project.overrides.diagramPos = {}; window.__pbi.state.ui.viewBox = null; }")
    pg.goto(URL + '#/dashboard'); pg.wait_for_timeout(3300); pg.screenshot(path=f'{SHOTS}/dashboard-desktop-dark.png')
    pg.goto(URL + '#/diagram'); pg.wait_for_timeout(500); pg.screenshot(path=f'{SHOTS}/diagram-desktop-dark.png')
    ip = b.new_context(viewport={'width':390,'height':844}, device_scale_factor=3, is_mobile=True, has_touch=True, color_scheme='light')
    m = ip.new_page(); m.on('pageerror', lambda e: errors.append('mobile pageerror: ' + str(e)))
    m.goto(URL); m.wait_for_selector('#view .page-head, #view .hero-empty'); m.screenshot(path=f'{SHOTS}/empty-iphone.png')
    m.click('[data-act="demo"] >> nth=0'); m.wait_for_selector('.gauge', timeout=60000); m.wait_for_timeout(3300)
    m.screenshot(path=f'{SHOTS}/dashboard-iphone.png'); m.screenshot(path=f'{SHOTS}/dashboard-iphone-full.png', full_page=True)
    m.goto(URL + '#/diagram'); m.wait_for_selector('#dg .dg-node'); m.wait_for_timeout(400); m.screenshot(path=f'{SHOTS}/diagram-iphone.png')
    ow = m.evaluate('() => document.documentElement.scrollWidth > window.innerWidth + 1')
    check('iPhone: brak poziomego przewijania strony', not ow)
    m.emulate_media(color_scheme='dark'); m.goto(URL + '#/dashboard'); m.wait_for_timeout(400); m.screenshot(path=f'{SHOTS}/dashboard-iphone-dark.png')
    m.click('#leaveDemo'); m.wait_for_timeout(500)
    check('zamknięcie demo ukrywa baner i czyści projekt', not m.is_visible('#demoBanner') and m.evaluate('() => !window.__pbi.D && window.__pbi.state.project.files.length === 0'))
    check('brak żądań do zewnętrznych serwerów', not ext, ext[:3])
    check('brak błędów konsoli / JS', not errors, errors[:5])
    b.close()
fails = [r for r in results if not r[1]]
print(f'\nWYNIK: {len(results)-len(fails)}/{len(results)} PASS')
json.dump([{'test':a,'ok':bb,'info':str(c)} for a,bb,c in results], open(os.path.join(HERE, 'wyniki-e2e.json'),'w'), ensure_ascii=False, indent=1)
