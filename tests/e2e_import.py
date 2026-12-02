import json, os, time
from playwright.sync_api import sync_playwright
import sys
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8765/'
HERE=os.path.dirname(os.path.abspath(__file__)); DATA=os.environ.get('DATA', os.path.join(HERE,'dane'))
SHOTS=os.environ.get('SHOTS', os.path.join(HERE,'zrzuty')); os.makedirs(SHOTS, exist_ok=True)
BIG=os.path.join(DATA,'..','big_sprzedaz.csv')
if not os.path.exists(BIG):
    import random; random.seed(3)
    with open(BIG,'w') as f:
        f.write('NrFaktury,Data,KlientID,ProduktID,Ilosc,Wartosc\n')
        for i in range(400000): f.write(f'F{i},2026-{random.randint(1,12):02d}-{random.randint(1,28):02d},K{random.randint(1,5000)},P{random.randint(1,300)},{random.randint(1,20)},{random.random()*1000:.2f}\n')
errors=[]; res=[]
def check(n,c,i=''): res.append((n,bool(c),str(i))); print(('PASS ' if c else 'FAIL ')+n+(' — '+str(i) if i else ''), flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900})
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL+'#/import'); pg.wait_for_selector('#fileInput', state='attached')
    files=sorted(os.path.join(DATA,f) for f in os.listdir(DATA))
    pg.set_input_files('#fileInput', files)
    pg.wait_for_function('() => window.__pbi.state.project.files.length === 7 && window.__pbi.state.project.files.every(f => f.status && f.status !== "wczytywanie")', timeout=60000)
    fs=pg.evaluate('() => window.__pbi.state.project.files.map(f => ({n:f.name, st:f.status, enc:f.detectedEncoding, sep:f.detectedSeparator, sheets:(f.sheets||[]).map(s=>s.name+":"+(s.totalRows||s.rows)), err:f.error}))')
    for f in fs: print('  ', f)
    check('import 7 formatów (CSV, XLSX, XLS, JSON, TXT, XML, Parquet)', all(not f['err'] for f in fs), [f['n'] for f in fs if f['err']])
    check('baner DEMO ukryty dla własnych plików', not pg.is_visible('#demoBanner'))
    check('CSV cp1250 wykryty', any(f['n']=='zamowienia.csv' and f['enc']=='windows-1250' for f in fs))
    pg.screenshot(path=os.path.join(SHOTS,'import-desktop.png'))
    pg.click('[data-act="analyze"] >> nth=0'); pg.wait_for_function('() => !!window.__pbi.D', timeout=60000)
    d=pg.evaluate('() => ({tables: window.__pbi.D.tables.map(t=>t.fileName+":"+t.rowCount+"x"+t.colCount), targets: window.__pbi.D.model.targets.map(t=>t.name), rels: window.__pbi.D.model.relationships.length, ready: window.__pbi.D.kpi.readiness})')
    print('  ', d)
    check('analiza plików testowych', len(d['tables'])==7 and any('pracownicy.xml:30' in t for t in d['tables']) and any('dostawy.parquet:500' in t for t in d['tables']), d['tables'])
    check('Polskie znaki z cp1250', 'późna' in json.dumps(pg.evaluate('() => window.__pbi.D.tables.find(t=>t.fileName==="zamowienia.csv").columns.find(c=>c.name==="Uwagi").top'), ensure_ascii=False))
    # big file
    pg.evaluate('() => window.__pbi.openProjects && 0')
    pg.goto(URL+'#/import'); pg.wait_for_selector('#fileInput', state='attached')
    t0=time.time(); pg.set_input_files('#fileInput', [BIG])
    pg.wait_for_function('() => window.__pbi.state.project.files.length === 8 && window.__pbi.state.project.files[7].status && window.__pbi.state.project.files[7].status !== "wczytywanie"', timeout=120000)
    pg.goto(URL+'#/import'); pg.wait_for_timeout(300); pg.click('[data-act="analyze"] >> nth=0')
    pg.wait_for_function('() => window.__pbi.D && window.__pbi.D.tables.length === 8', timeout=240000)
    el=time.time()-t0
    big=pg.evaluate('() => { const t = window.__pbi.D.tables.find(t=>t.fileName==="big_sprzedaz.csv"); return {rows:t.rowCount, grainSampled:t.grain.sampled, dupSampled:t.duplicates.sampled, distinctCapped:t.columns.some(c=>c.distinctCapped), facts: window.__pbi.D.model.targets.filter(x=>x.kind==="fakt").map(x=>x.name)} }')
    check('duży plik CSV 400 tys. wierszy (15 MB)', big['rows']==400000, f'{el:.1f}s {big}')
    pg.goto(URL+'#/dashboard'); pg.wait_for_timeout(500); dtx = pg.inner_text('#view').lower()
    pg.goto(URL+'#/profiling'); pg.wait_for_selector('#tablePick'); tid = pg.evaluate('() => window.__pbi.D.tables.find(t=>t.fileName==="big_sprzedaz.csv").id'); pg.select_option('#tablePick', tid); pg.wait_for_timeout(500)
    check('informacja o próbkowaniu widoczna (pulpit + profilowanie)', 'próbkowanie' in dtx and 'próbce' in pg.inner_text('#view').lower())
    check('brak błędów', not errors, errors[:3])
    b.close()
print(f"WYNIK: {sum(r[1] for r in res)}/{len(res)} PASS")
json.dump([{'test':a,'ok':b,'info':c} for a,b,c in res], open(os.path.join(HERE,'wyniki-e2e-import.json'),'w'), ensure_ascii=False, indent=1)
