# Power BI Data Master

Aplikacja webowa, która analizuje pliki biznesowe (Excel, CSV, JSON, TXT, XML, Parquet) i przygotowuje kompletny projekt modelu danych dla Power BI: profil kolumn, ocenę jakości, poziom szczegółowości (grain), relacje, schemat gwiazdy, diagram, kroki i kod Power Query (M), katalog miar DAX, rekomendacje wydajności, porównanie architektur, pytania do użytkownika i plan wdrożenia — z eksportem dokumentacji.

**Prywatność:** cała analiza działa lokalnie w przeglądarce. Pliki nie są wysyłane na żaden serwer. Biblioteki są dołączone do repozytorium (`vendor/`), aplikacja nie pobiera nic z zewnętrznych CDN.

Wersja online (GitHub Pages): zobacz link w opisie repozytorium.

---

## Spis treści

1. [Uruchomienie](#uruchomienie)
2. [Co działa](#co-działa)
3. [Architektura frontendu](#architektura-frontendu)
4. [Mechanizm analizy](#mechanizm-analizy)
5. [Ograniczenia analizy w przeglądarce](#ograniczenia-analizy-w-przeglądarce)
6. [Rekomendowany backend (FastAPI + DuckDB/Polars)](#rekomendowany-backend)
7. [Model API](#model-api)
8. [Struktura przechowywania danych](#struktura-przechowywania-danych)
9. [Instalacja wersji z backendem](#instalacja-wersji-z-backendem)
10. [Testy](#testy)
11. [Licencje bibliotek](#licencje-bibliotek)

---

## Uruchomienie

Aplikacja to statyczne pliki — wystarczy dowolny serwer HTTP (moduły ES i Web Worker nie działają z `file://`).

```bash
git clone https://github.com/<konto>/<repozytorium>.git
cd <repozytorium>
python3 -m http.server 8080
# otwórz http://localhost:8080
```

Alternatywnie: `npx serve .` albo GitHub Pages (Settings → Pages → branch `main`, folder `/`).

Pierwsze kroki:

1. **Dane demonstracyjne** — przycisk na pulpicie wczytuje syntetyczny zestaw (sprzedaż z dwóch lat, klienci, produkty, budżet w układzie szerokim, wizyty handlowców). Wyniki są wtedy oznaczone banerem **DEMO**.
2. **Import danych** — przeciągnij pliki lub wybierz je z dysku, ustaw opcje (arkusz, wiersz nagłówka, kodowanie, separator, format dat i liczb, grupa źródła) i kliknij **Analizuj dane**.
3. Przejdź przez sekcje w menu: profilowanie → jakość → mapowanie → grain → relacje → model → diagram → Power Query → DAX → wydajność → architektura → pytania → plan → eksport.

Bez danych każda sekcja pokazuje pusty stan — aplikacja nie wyświetla przykładowych liczb udających wyniki.

## Co działa

| Obszar | Zakres |
|---|---|
| Import | XLSX, XLSM, XLSB, XLS, ODS, CSV, TXT/TSV, JSON (tablica, obiekt z tablicami, NDJSON, zagnieżdżenia spłaszczane), XML (powtarzające się elementy), Parquet (Snappy, Gzip, Brotli, Zstd, LZ4); wiele plików naraz; wybór arkuszy; wiersz nagłówka per arkusz; podgląd surowych wierszy; kodowanie UTF-8 / Windows-1250 / ISO-8859-2 / UTF-16 z automatycznym wykrywaniem; separator kolumn i dziesiętny; format dat; grupowanie plików w źródła; zapis konfiguracji importu (lokalnie + eksport/import JSON) |
| Profilowanie | typ danych, % braków, liczba i % unikalnych, min/max, sumy, średnia, mediana, zakresy dat, najczęstsze wartości, niespójne typy, błędy Excela, liczby i daty zapisane jako tekst, wiodące zera, nadmiarowe spacje, warianty wielkości liter, kolumny stałe i puste, kandydaci na klucze główne i obce, dane osobowe (e-mail, telefon, PESEL z sumą kontrolną, NIP, IBAN, numer karty z Luhnem, kod pocztowy, IP, nazwy kolumn) |
| Jakość | ocena 0–100 dla tabeli i kolumny z uzasadnieniem (lista konkretnych problemów z liczbami) |
| Klasyfikacja | rola tabeli (fakt, wymiar, słownik, kalendarz, pomost, mapująca) i podtyp (sprzedaż, budżet, klienci…) z pewnością i powodami; możliwość nadpisania |
| Grain | najmniejsza unikalna kombinacja 1–3 kolumn, opis biznesowy, układ szeroki (miesiące w kolumnach) z opisem po unpivot, potwierdzanie/edycja |
| Ryzyka | fan-out, wiele-do-wielu, duplikaty kluczy, osierocone rekordy, różne poziomy szczegółowości, różne okresy — każde z przykładem z danych i rozwiązaniem |
| Mapowanie | grupy kolumn o tym samym znaczeniu (słownik pojęć + podobieństwo nazw + nakładanie wartości), nazwa standardowa, typ, reguła transformacji, zatwierdź / odrzuć / zmień nazwę |
| Model | schemat gwiazdy / konstelacja / płatek śniegu z uzasadnieniem; tabele faktów, wymiarów (w tym wywiedzione wspólne wymiary), kalendarz, mapujące, pomostowe, agregacyjne, tabela miar; dołączanie (append) plików o tym samym układzie; relacje z kardynalnością, kierunkiem, aktywnością i ryzykiem; wykrywanie niejednoznacznych ścieżek |
| Diagram | interaktywny SVG: przeciąganie tabel (pozycje zapisywane), przesuwanie i powiększanie widoku, edycja / usuwanie / dodawanie relacji, przywrócenie automatycznych, przeliczenie rekomendacji po każdej zmianie |
| Power Query | parametry (folder danych, rok), kroki z instrukcją w interfejsie, powodem i wpływem na wydajność, gotowy kod M dla każdej tabeli docelowej, lista kontrolna 20 transformacji |
| DAX | katalog miar (sumy, liczności, średnie, mediany, udziały, ranking, PM/PY/MoM/YoY/MTD/QTD/YTD, średnie kroczące, plan vs wykonanie, porównania źródeł, wskaźniki jakości) z opisem, formatem, założeniami, interpretacją i sposobem walidacji; kolumny obliczeniowe osobno |
| Wydajność | rekomendacje z poziomem wpływu (wysoki/średni/niski), konsekwencją i kompromisem; szacunek rozmiaru modelu |
| Architektura | warianty A (Power BI Desktop + pliki), B (Dataflows Gen2 / Lakehouse), C (hurtownia + warstwy) w 10 kryteriach; reguła wyboru zależna od wolumenu, liczby źródeł i odpowiedzi użytkownika |
| Pytania i decyzje | pytania generowane z niejednoznaczności w danych; odpowiedzi zapisywane w projekcie i wpływające na model, kod, architekturę i plan |
| Plan | 16 kroków z celem, działaniami, rezultatem, zależnościami, ryzykami i kryterium akceptacji; testy poprawności; odhaczanie postępu |
| Pulpit | wskaźnik gotowości (0–100) z wagami składowych, KPI, decyzje do podjęcia, ryzyka |
| Eksport | XLSX (arkusz na sekcję + kod M), CSV (wybrana sekcja, UTF-8 z BOM, średnik), JSON, Markdown, HTML (z diagramem), PDF (wydruk przeglądarki) |
| Projekty | autozapis w IndexedDB (konfiguracja, wyniki, decyzje, układ diagramu i surowe pliki do 150 MB), lista projektów, eksport/import projektu do JSON |
| Oznaczenia | każda informacja jest oznaczona jako *fakt z danych*, *założenie*, *rekomendacja* lub *wymaga decyzji*; pewność pokazana przy klasyfikacjach, mapowaniach, relacjach i tabelach |

## Architektura frontendu

Czysty JavaScript (moduły ES), bez frameworka i bez kroku budowania.

```
index.html                 powłoka aplikacji, ikony SVG, meta iOS
css/app.css                tokeny (jasny/ciemny), efekt szkła, komponenty, wydruk
js/app.js                  routing (hash), nawigacja, import, analiza, projekty, autozapis
js/state.js                stan projektu i zdarzenia zmian
js/storage.js              IndexedDB (projekty, surowe pliki) + localStorage (profile importu)
js/workerClient.js         komunikacja z Web Workerem (postęp, błędy plików)
js/worker.js               WEB WORKER: dekodowanie, parsowanie, profilowanie, grain, duplikaty, analiza par kolumn
js/engine.js               łączy moduły analizy w obiekt wyników (computeDerived)
js/semantics.js            słownik pojęć biznesowych PL/EN, rola kolumn i tabel, układ szeroki
js/quality.js              oceny jakości z uzasadnieniem
js/mapping.js              mapowanie kolumn i nazwy standardowe
js/relations.js            kandydaci na relacje (zawieranie wartości, kardynalność, ryzyka)
js/grain.js                opis poziomu szczegółowości i ryzyka łączenia
js/model.js                model docelowy (fakty, wymiary, kalendarz, relacje, schemat)
js/powerquery.js           kroki i kod M
js/dax.js                  miary i kolumny obliczeniowe DAX
js/performance.js          rekomendacje wydajności
js/architecture.js         warianty A/B/C i reguła wyboru
js/questions.js            pytania do użytkownika i decyzje
js/plan.js                 plan wdrożenia i testy
js/export.js               generowanie dokumentacji
js/demo.js                 deterministyczny generator danych demonstracyjnych
js/views/*.js              18 widoków (render + mount), ładowane dynamicznie
vendor/                    SheetJS (xlsx), hyparquet + kompresory (Parquet)
```

Przepływ: pliki → `worker.js` (parsowanie i profilowanie poza wątkiem głównym) → wynik analizy zapisany w projekcie → `engine.js` przelicza wszystkie rekomendacje z uwzględnieniem nadpisań użytkownika (`project.overrides`: role tabel, grain, mapowania, relacje, decyzje, pozycje na diagramie). Każda zmiana decyzji uruchamia tylko szybkie przeliczenie (`computeDerived`, kilkadziesiąt ms), bez ponownego czytania plików.

XML jest parsowany w wątku głównym (`DOMParser` nie jest dostępny w workerze), a wynik jest przekazywany do workera jako tabela.

## Mechanizm analizy

1. **Dekodowanie** — BOM; próba UTF-8 w trybie ścisłym; przy błędzie Windows-1250 (polskie znaki z Excela). Separator: zgodność liczby pól w pierwszych wierszach dla `; , tab |`.
2. **Klasyfikacja wartości** — każda komórka: pusta / tekstowy brak (`NULL`, `brak`, `-`, `#N/A`…) / błąd Excela / logiczna / całkowita / dziesiętna (przecinek lub kropka, separatory tysięcy, waluta, procent) / data (ISO, `dd.mm.rrrr`, `dd/mm/rrrr`, `rrrr-mm`, numer seryjny Excela; daty niejednoznaczne liczone osobno) / tekst. Typ kolumny = typ dominujący; reszta to niespójności z przykładami.
3. **Profil** — liczności, unikalne (dokładnie do 200 tys. wartości), statystyki, top 10, wzorce jakości, dane osobowe (wartości + nazwa kolumny).
4. **Semantyka** — nazwy kolumn porównywane ze słownikiem pojęć (klient, produkt, data, kwota, ilość, region, budżet…) po normalizacji polskich znaków i tokenów; rola kolumny: klucz, data, miara, atrybut, opis. Rola tabeli z ważonych punktów (udział miar, dat, kluczy, unikalność, liczba wierszy, słowa w nazwie pliku).
5. **Grain** — przeszukanie kombinacji 1–3 kolumn kandydujących (klucze, daty, atrybuty o średniej kardynalności) pod kątem unikalności; najmniejsza unikalna kombinacja opisana biznesowo.
6. **Relacje** — dla par kolumn o zgodnym znaczeniu lub typie: odsetek wartości jednej kolumny zawartych w drugiej (po normalizacji), unikalność stron → `1:*`, `1:1` lub `*:*`; osierocone wartości i przykład mnożenia wierszy (fan-out).
7. **Model** — fakty i wymiary z ról; pliki o tym samym układzie są dołączane; wspólne atrybuty bez tabeli wymiaru stają się wymiarami wywiedzionymi; kalendarz z zakresu dat; relacje kierowane od wymiaru do faktu, jednokierunkowe; druga ścieżka między tymi samymi tabelami jest oznaczana jako nieaktywna.
8. **Rekomendacje** — Power Query, DAX, wydajność, architektura, pytania i plan generowane deterministycznie z powyższych wyników i decyzji.

Duże pliki: profilowanie obejmuje wszystkie wiersze, ale grain (do 200 tys. wierszy), duplikaty (do 500 tys.), mediana (próbka 10 tys.) i liczba unikalnych (limit 200 tys.) mogą być liczone na próbce — aplikacja pokazuje wtedy wyraźną informację na pulpicie i w profilowaniu.

## Ograniczenia analizy w przeglądarce

- **Pamięć** — cały plik trafia do pamięci karty. Praktyczny limit to ok. 100–300 MB danych (zależnie od urządzenia; na iPhonie mniej). Pliki powyżej 150 MB nie są zapisywane w IndexedDB — po ponownym otwarciu projektu trzeba je dodać jeszcze raz, żeby przeliczyć analizę (wyniki i decyzje zostają).
- **Próbkowanie** — dla dużych tabel część statystyk jest przybliżona (patrz wyżej).
- **Formaty** — XLSB/ODS przez SheetJS bez makr; zaszyfrowane skoroszyty nie są obsługiwane; Parquet bez zagnieżdżonych typów złożonych (są spłaszczane do tekstu); XML tylko o regularnej strukturze rekordów.
- **Semantyka** — rozpoznawanie znaczenia kolumn opiera się na słowniku nazw i wartościach. Nietypowe nazwy (np. `F1`, `Kol_7`) dają niską pewność — wtedy aplikacja zadaje pytanie zamiast zgadywać.
- **Relacje między dużymi tabelami** — porównanie wartości wykorzystuje zbiory unikalnych wartości (limit 200 tys.), więc dla bardzo dużych kluczy dopasowanie jest szacunkiem.
- **Brak połączeń do baz** — przeglądarka nie połączy się z SQL Server, Oracle ani API bez pośrednika.
- **Jeden użytkownik** — projekty są w przeglądarce jednego urządzenia; współdzielenie przez eksport JSON.
- **Kod M i DAX** — generowany na podstawie wykrytej struktury; przed wdrożeniem trzeba go sprawdzić w Power BI Desktop (np. nazwy arkuszy, ścieżki, ustawienia regionalne).

## Rekomendowany backend

Dla plików powyżej kilkuset MB, wielu użytkowników, harmonogramów i połączeń z bazami: **FastAPI + DuckDB (analiza SQL na plikach) + Polars (profilowanie kolumnowe)**.

- **DuckDB** czyta CSV/Parquet/XLSX bezpośrednio z dysku lub S3, liczy `COUNT(DISTINCT)`, grain (`GROUP BY … HAVING COUNT(*) > 1`) i zawieranie kluczy (`SEMI/ANTI JOIN`) na pełnych danych bez próbkowania i bez ładowania całości do RAM.
- **Polars** — szybkie profilowanie typów i wzorców (wyrażenia leniwe, wielowątkowość).
- **FastAPI** — REST + zadania w tle (analiza trwa minuty), WebSocket/SSE do postępu.
- Ten sam frontend: moduły `semantics/model/powerquery/dax/...` działają na wyniku analizy (JSON), więc backend musi tylko zwracać ten sam format profilu (`analysis.tables[]`, `analysis.pairs[]`), co worker.

Architektura wdrożenia:

```
Przeglądarka (ten frontend)
   │  HTTPS (upload wieloczęściowy / presigned URL)
FastAPI ── kolejka zadań (RQ/Celery/Arq) ── worker analizy (DuckDB + Polars)
   │                                              │
PostgreSQL (projekty, decyzje, wyniki JSONB)   magazyn plików (dysk / S3 / Azure Blob)
```

## Model API

```
POST   /api/projects                         utwórz projekt {name}
GET    /api/projects                         lista projektów
GET    /api/projects/{id}                    projekt (pliki, ustawienia, decyzje, wyniki)
PATCH  /api/projects/{id}                    nazwa, nadpisania (overrides)
DELETE /api/projects/{id}

POST   /api/projects/{id}/files              upload (multipart) lub {url} → {fileId}
GET    /api/projects/{id}/files/{fid}/inspect?sheet=&headerRow=&encoding=&separator=
                                             arkusze, wykryte kodowanie/separator, 20 surowych wierszy
PUT    /api/projects/{id}/files/{fid}/options  ustawienia importu
DELETE /api/projects/{id}/files/{fid}

POST   /api/projects/{id}/analyze            uruchom analizę → {jobId}
GET    /api/jobs/{jobId}                     status, postęp %, błędy plików
GET    /api/jobs/{jobId}/events              SSE: postęp na żywo
GET    /api/projects/{id}/analysis           wynik: tables[] (profil kolumn, grain, duplikaty), pairs[]
GET    /api/projects/{id}/derived            model, relacje, PQ, DAX, plan… (lub liczone we frontendzie)

PUT    /api/projects/{id}/decisions/{qid}    {answer, note}
PUT    /api/projects/{id}/relationships      lista relacji użytkownika
GET    /api/projects/{id}/export?format=xlsx|csv|json|md|html|pdf
GET    /api/import-profiles                  zapisane konfiguracje importu
```

Przykład elementu `analysis.tables[].columns[]`:

```json
{ "name": "KlientID", "detected": "text", "rows": 10006, "nullCount": 0, "nullPct": 0,
  "distinct": 301, "uniquePct": 0.03, "isUnique": false,
  "top": [{ "value": "K0012", "count": 61 }], "leadingZero": 0, "spaces": 0,
  "caseVariantGroups": 0, "pii": [] }
```

## Struktura przechowywania danych

**W przeglądarce (ta wersja):**

| Magazyn | Klucz | Zawartość |
|---|---|---|
| IndexedDB `pbi-data-master` / `projects` | `id` projektu | nazwa, daty, lista plików z opcjami importu, `analysis` (profil), `overrides` (decyzje, mapowania, relacje, pozycje diagramu, postęp planu), flaga demo |
| IndexedDB `pbi-data-master` / `files` | `projektId/plikId` | surowy `ArrayBuffer` pliku (do 150 MB) do ponownej analizy |
| localStorage | `pbi-import-profiles` | konfiguracje importu wg nazwy pliku |
| localStorage | `pbi-theme`, `pbi-last-project` | motyw, ostatni projekt |

**Z backendem (propozycja):**

```
projects(id uuid, name, owner, created_at, updated_at, overrides jsonb, demo bool)
files(id uuid, project_id, name, ext, size, storage_key, options jsonb, status, error)
analyses(id uuid, project_id, created_at, engine_version, result jsonb)   -- profil tables[] i pairs[]
decisions(project_id, question_id, answer, note, decided_by, decided_at)
jobs(id uuid, project_id, kind, status, progress, started_at, finished_at, error)
storage:  s3://bucket/{project_id}/{file_id}/{oryginalna_nazwa}
```

## Instalacja wersji z backendem

Repozytorium zawiera tylko frontend. Szkic uruchomienia backendu:

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install fastapi "uvicorn[standard]" duckdb polars pyarrow openpyxl python-multipart
# app/main.py: endpointy z sekcji „Model API”, analiza w DuckDB, wynik w formacie analysis.tables[]
uvicorn app.main:app --reload --port 8000
```

We frontendzie wystarczy zamienić `js/workerClient.js` na klienta HTTP wywołującego `POST /analyze` i pobierającego `GET /analysis` — reszta aplikacji pozostaje bez zmian.

## Testy

Folder `tests/`:

- `e2e.py` — Playwright (Chromium headless): puste stany wszystkich 18 widoków, dane demonstracyjne, każdy widok, przeciąganie tabeli na diagramie, edycja / usunięcie / dodanie / przywrócenie relacji, decyzja zmieniająca architekturę, odrzucenie mapowania, eksport XLSX/JSON/MD/HTML/CSV/PDF, przywrócenie projektu z IndexedDB po odświeżeniu, brak przewijania w poziomie na iPhonie, brak żądań do zewnętrznych serwerów, brak błędów JS; zrzuty ekranu.
- `e2e_import.py` — import 7 formatów (CSV Windows-1250, XLSX, XLS, JSON, TXT, XML, Parquet), analiza, polskie znaki, duży plik CSV (400 tys. wierszy) i informacja o próbkowaniu.
- `generuj_dane_testowe.mjs` — generator plików testowych (wymaga `npm i xlsx hyparquet-writer`).

```bash
pip install playwright && python3 -m playwright install chromium
python3 -m http.server 8765 &
python3 tests/e2e.py http://127.0.0.1:8765/
python3 tests/e2e_import.py http://127.0.0.1:8765/
```

## Licencje bibliotek

- [SheetJS Community Edition](https://sheetjs.com) 0.20.3 — Apache 2.0 (`vendor/LICENSE-sheetjs.txt`)
- [hyparquet](https://github.com/hyparam/hyparquet) i hyparquet-compressors — MIT (`vendor/LICENSE-hyparquet*.txt`)

Dane demonstracyjne są w całości syntetyczne (generowane w przeglądarce, adresy e-mail w domenie `example.com`).
