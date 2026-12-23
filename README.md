# TTC Bystřice — web oddílu stolního tenisu

🌐 **Web:** https://sulii01.github.io/TTC_Bystrice/
👥 **Interní** (zápasy, tréninky, ankety pro členy): https://sulii01.github.io/TTC_Bystrice/interni.html
🔐 **Správa webu** (aktuality, galerie, informace, členové): https://sulii01.github.io/TTC_Bystrice/sprava.html
📥 **Data ze STIS** (nahrávání, jen admin): https://sulii01.github.io/TTC_Bystrice/stis-import.html
📦 **Repozitář:** https://github.com/Sulii01/TTC_Bystrice

Klubový web TTC Bystřice (Bystřice nad Olší, OSST Frýdek-Místek, ID oddílu na STIS `420802047`),
4 družstva mužů A–D. Statický web na **GitHub Pages** (větev `main`), data o soutěžích ze systému
**STIS ČAST** (stis.ping-pong.cz), aktuality, galerie, účty a Interní v **Supabase**.
Návod pro správce webu (klikání krok za krokem) je v `zapisky.md`.

---

## Pravidla pro práci v tomto repozitáři

- **Jazyk:** web, texty, komentáře v kódu a commity **česky**. S uživatelem česky a srozumitelně
  (není programátor), s konkrétními kroky klikání.
- **Názvosloví:** když uživatel píše „správce“ nebo „správce webu“, myslí roli **Správce klubu** (`spravce`).
  „Designer“ = role **Editor**.
- **Postup změn:** dokud web není v plném provozu, změny jdou **rovnou do `main`** (bez PR, přání uživatele 12/2026);
  pracovní větev `claude/nice-volta-gaw8ow` se jen srovná s `main` a pushne. Web se nasadí z `main` za 1–3 min.
- **GitHub:** přes `gh api` (REST). GraphQL / `gh pr` nefungují.
- **Cache:** při změně CSS/JS zvednout `?v=N` u **všech** `<link>`/`<script>` ve všech `*.html`
  (aktuálně **`v=43`**), jinak uživatel vidí starou verzi. Uživateli připomenout Ctrl+F5.
- **Ověřování před nasazením:** Chromium přes Playwright (`/opt/pw-browsers/chromium`), šířka 1280 i 390 px,
  žádné chyby v konzoli, žádné vodorovné přetékání (`scrollWidth`). Na STIS ani Supabase se z vývojového
  prostředí **nedostaneme** (proxy je blokuje) → Supabase se nahrazuje zkušební náhradou (Playwright `route`,
  tabulky v paměti) a SQL migrace se zkouší v místním PostgreSQL 16 (`/usr/lib/postgresql/16/bin`, data v
  `/var/lib/postgresql/ttc`, náhrada `auth.uid()` přes `current_setting('test.uid')`, role `anon`/`authenticated`).
  Vzorky stránek STIS jsou v historii gitu (commity `1a13a9b` hráči/soupiska, `207acdb` zápisy).
  Uživateli vždy říct, že testy byly na zkušebních datech.
- **STIS neobcházet:** STIS od 18. 11. 2026 blokuje automatické stahování. **Nikdy** ochranu neobcházet
  (žádný headless prohlížeč, maskování, neoficiální API). Data jen přes „Poslat na web TTC“
  (člověk má stránku otevřenou ve svém prohlížeči), nebo po případném souhlasu STIS.
- **Odkazy na STIS** jen na stránkách týmů, v Datech ze STIS, v patičce a u „Živé rozlosování“.
  Na stránkách hráčů a zápisů ne.
- **Tajné údaje:** do repozitáře patří jen veřejný klíč `sb_publishable_…`, nikdy `sb_secret_…`.
- **Změny databáze** = nový soubor `supabase/migrace-NN-….sql` (idempotentní, jde spustit znovu) + doplnit
  ho na konec `supabase/schema.sql`. Uživatel ho spustí v Supabase (SQL Editor → New query → Run).
  Kód musí bez migrace aspoň srozumitelně hlásit „chybí migrace NN“, ne spadnout.
  **Spuštěné migrace: 01–11 (všechny).**

---

## Struktura

| Soubor / složka | Co to je |
|---|---|
| `index.html` | hlavní stránka: úvod, aktuality, výsledky posledních zápasů, nejbližší zápasy, naše týmy, tabulky, „Přijďte si zahrát“ (obsah ze Správy webu → Informace), fotogalerie |
| `tym-a.html` … `tym-d.html` | stránky družstev: info, tabulka, rozpis (skóre → `zapas.html`), sestava (jména → `hrac.html`) |
| `hrac.html` + `js/hrac.js` | detail hráče (`?id=`): STR, graf (Chart.js 4.4.1), výhry, bilance, historie, zápasy, soupeři |
| `hraci.html` + `js/hraci.js` | hráči klubu (jen ze soupisek A–D, 24) z `data/hraci/index.json`, filtr A–D |
| `zapas.html` + `js/zapas.js` | zápis o utkání (`?id=`): výsledek, hry se sety, statistika hráčů |
| `galerie.html` | fotogalerie, alba podle let (`?rok=`) |
| `interni.html` + `js/interni.js` | **Interní**: přihlášení/registrace, Přehled, Zápasy, Tréninky, Ankety, Profil (`#profil`); na `sprava.html` vykresluje i záložku Členové |
| `sprava.html` + `js/sprava.js` | **Správa webu**: Aktuality, Fotogalerie, Data ze STIS (odkaz), Informace, Členové; `#novy` = volba „+ Nový příspěvek“ |
| `js/interni-hlavicka.js` | hlavička Interní/Správy: vlevo logo (zpět na web), vpravo podle rolí „← Interní“, „+ Nový příspěvek“, „Správa webu“, „Profil“, „Odhlásit“ + červené číslo čekajících registrací |
| `stis-import.html` + `js/stis-import.js` | Data ze STIS: bookmarklet „Poslat na web TTC“, „Poslat všechno“, přehled stránek k nahrání s filtrem (jen admin) |
| `admin.html`, `clenove.html` | jen přesměrování na `sprava.html` / `interni.html` (staré odkazy, už rozeslané registrační odkazy) |
| `js/supabase-config.js` | URL + veřejný klíč Supabase, buckety, `window.ttcSupabase()` = jeden společný klient pro Interní, Správu a STIS; úložiště přihlášení `ttcUloziste` (sessionStorage = do zavření prohlížeče) |
| `js/obsah.js` | veřejné stránky: aktuality (více fotek), galerie, alba, „Přijďte si zahrát“ z `obsah_webu` |
| `js/main.js` | mobilní menu (zavírá se po výběru i klepnutím mimo, hamburger pod 1000 px), lightbox s listováním (šipky, klávesy, swipe), proběhlé „nejbližší zápasy“ |
| `css/style.css` | celý vzhled (barvy v `:root`), na konci sekce Interní/Správa (`.cl-…`, `.sprava-…`) |
| `aktualizovat_data.py` | zpracování dat ze STIS → HTML (značky DATA), `data/*.json` |
| `stis_hraci.py`, `stis_zapisy.py` | parsery stránky hráče a zápisu o utkání |
| `data/hraci/ID.json`, `index.json` | hráči (generuje skript) |
| `data/zapisy/ID.json`, `index.json` | zápisy o utkání (generuje skript) |
| `data/zapasy.json` | všechny zápasy týmů z rozpisů pro Interní (klíč `B-13` = tým + kolo, `misto` z dřívějších zápisů soupeře) |
| `data/stis-potreba.json` | seznam stránek STIS k nahrání (generuje skript) |
| `data/stis-vzor/adresar-*.html` | (až budou nahrané) surové stránky „Adresář soutěže“ jako vzor pro budoucí parser kontaktů |
| `supabase/` | `schema.sql` (vše) + migrace 01–11, viz níže |
| `tisk/` | tiskové předlohy: A5 ke stolům, 2×A5 na A4, QR kódy v `tisk/qr/` |
| `images/` | `Logo.png`, `Banner-bez-textu.jpg`, `hraci/` (fotky hráčů ručně, `ID.jpg`) |
| `.github/workflows/` | `aktualizovat-data.yml` (po nahrání + každou hodinu + pondělní kontrola), `supabase-probuzeni.yml` (každé 3 dny) |
| `zapisky.md` | návod pro správce webu |
| `CLAUDE.md` | pokyny pro Claude Code — načte tento README (`@README.md`) + nejdůležitější pravidla |
| `.claude/skills/`, `skills-lock.json` | Supabase skills pro Claude Code (`supabase`, `supabase-postgres-best-practices`, z `npx skills add supabase/agent-skills`); aktualizace `npx skills update` |

Generované části HTML jsou mezi značkami `<!-- DATA:XXX:START -->` … `<!-- DATA:XXX:END -->`
(TABULKA, ROZPIS, SOUPISKA, VYSLEDKY:A–D, NEJBLIZSI:A–D, TABULKA:A–D, STAV) — ručně se mezi nimi neupravuje.

---

## Data ze STIS

1. STIS od 18. 11. 2026 automatické stahování blokuje (vrací prázdnou stránku, kód 203).
2. Admin jednou přetáhne do záložek prohlížeče tlačítko **⇪ Poslat na web TTC** (bookmarklet, `verze: 2`;
   po změně jeho kódu ho musí přetáhnout znovu).
3. Na otevřené stránce STIS klikne na záložku → bookmarklet znovu načte **právě otevřenou** stránku, zkomprimuje
   ji (gzip+base64), otevře `stis-import.html` a pošle ji `postMessage` (kontrola původu `https://stis.ping-pong.cz`).
   Okno ji uloží do Supabase `stis_stranky` pod klíčem (`tabulka/6722`, `los/6722/66623`, `soupiska/6722`,
   `hrac/43941`, `zapis/672666`, `adresar/6722`). Klíče musí odpovídat ve **dvou místech**:
   `klic_stranky()` v `aktualizovat_data.py` a `klicStranky()` v `js/stis-import.js`.
4. **„Poslat všechno“:** okno pak nabídne nahrání všech potřebných stránek — karta STIS je načítá postupně
   (1 stránka / 3 s, max. 60, jen na kliknutí, jen cesty na STIS).
5. Uložení spustí v databázi spouštěč (migrace 04: `pg_net` + klíč GitHubu ve Vault `github_token`, jen „Actions: write“)
   → GitHub Actions `aktualizovat-data.yml` → za 2–3 min na webu. Záložně běží každou hodinu (`concurrency` brání
   souběhu). **Každé pondělí** kontrola stáří (tabulky/rozpisy starší 10 dní → chyba → e-mail).
6. `stis-import.html` ukazuje jen stránky k nahrání (nenahrané nebo starší 4 dní), filtr podle druhu a týmu.
7. **Stránka oddílu se nepoužívá** (uváděla 7 hráčů mimo soupisky; na přání uživatele jen soupisky A–D).
8. **Adresář soutěže** (`adresar/ID`) se zatím jen ukládá jako vzor do `data/stis-vzor/` — URL odhadnutá
   (`/adresar/svaz-…/rocnik-…/soutez-…`); až bude nahraný, napsat parser kontaktů, heren a kapitánů.
9. Nefunguje: vložení STIS přes `iframe` (prázdné okno).

---

## Supabase (projekt `ttc-bystrice`)

- URL `https://fptbjlorsntkhvxwipbk.supabase.co`, klíč `sb_publishable_CSbr0yhY2wwplXYcohfMfQ_URL_W_e0` (veřejný).
- **Authentication:** registrace zapnuté („Allow new users to sign up“), **„Confirm email“ vypnuté**
  (bez vlastního SMTP jde jen pár e-mailů za hodinu). Nový účet nic nevidí, dokud ho správce neschválí.
- **Storage (veřejné pro čtení):** `galerie`, `aktuality`, `profily` (`profily/<user_id>/…`).
- **Vault:** `github_token` (spouštění GitHub Actions po nahrání ze STIS).
- **Authentication → URL Configuration:** Site URL `https://sulii01.github.io/TTC_Bystrice/interni.html`,
  Redirect URLs `https://sulii01.github.io/TTC_Bystrice/**` — jinak odkazy z e-mailů (nové heslo) vedou na `localhost:3000`.
  Neplatný/prošlý odkaz (`#error_code=otp_expired`) Interní srozumitelně ohlásí na přihlašovací obrazovce.

**Migrace:**
| # | Co |
|---|---|
| 01 | alba fotogalerie podle roku (`galerie.rok`) |
| 02 | fotka u aktuality, bucket `aktuality` |
| 03 | `stis_stranky` (stránky nahrané ze STIS) |
| 04 | okamžité spuštění zpracování po nahrání (`pg_net`, Vault) |
| 05 | Interní: `clenove`, `soupisky`, `kapitani`, `nastaveni` (pozvánka), `odpovedi`, `zapasy_zmeny`, `sestavy`, `treninky_zmeny`, `ankety`, `hlasy`, RPC `registrovat_clena`, RLS |
| 06 | `clenove.role` jako **seznam** (`admin`, `spravce`, `editor`), `moje_role()` z `clenove`, `aktuality.fotky` (více fotek) |
| 07 | profilovky (`clenove.foto`, bucket `profily`, RPC `nastavit_profilovku`), jméno ze soupisky jen jednou |
| 08 | `treninky` (každý termín zvlášť, `serie` pro opakované) |
| 09 | `je_clen()` = schválený **a** (hráč ze soupisky **nebo** správce/admin); jméno po schválení přiřadí jen správce |
| 10 | `obsah_webu` (upravitelné texty, klíč `prijdte`) — čte každý, píše správce/admin |
| 11 | `smi_interni()`: schválený člen mimo soupisky (bez role editor) vidí a odpovídá na **tréninky** a **ankety pro celý klub** (+ profilovka); zápasy, soupisky, sestavy a týmové ankety dál jen `je_clen()` |

**Klíčové funkce v databázi:** `ma_roli(r)`, `ridi_klub()` (správce/admin), `je_clen()`, `moje_tymy()`,
`smi_interni()`, `je_kapitan(t)`, `vidi_tym(t)` (null = celý klub → `smi_interni()`), `ridi_tym(t)`, `moje_role()` ('admin' pro admina i správce, 'editor', jinak záloha
`role_uzivatelu`), trigger `hlidat_roli_admin` (roli admin mění jen admin).
- Bezplatný projekt se po 7 dnech bez aktivity uspí → `supabase-probuzeni.yml` se připojí každé 3 dny.
- Fotky se před nahráním zmenšují v prohlížeči (aktuality/galerie max. 1600 px, profilovky čtverec 400 px).

---

## Interní a Správa webu

### Role a přístup
| Kdo | Interní | Správa webu | „+ Nový příspěvek“ |
|---|---|---|---|
| Hráč klubu (má `hrac_id`), bez role | ✓ | ✗ | ✗ |
| Člen mimo soupisky (registrace „Nejsem v seznamu“), bez role | jen Přehled, Tréninky, Ankety pro celý klub | ✗ | ✗ |
| Editor (hráč klubu) | ✓ | Aktuality, Fotogalerie | ✓ |
| Editor mimo klub (registrace „Nejsem v seznamu“) | ✗ (jen vlastní profil) | Aktuality, Fotogalerie | ✓ |
| Správce klubu | ✓ (celý klub) | Aktuality, Fotogalerie, Informace, Členové | ✓ |
| Admin | ✓ (celý klub) | + Data ze STIS | ✓ |

- Člověk může mít **víc rolí** (zaškrtávátka ve Správě webu → Členové; ukládá se až tlačítkem „Uložit změny“
  v liště dole). Nová role = rozšířit kontrolu `clenove_role_platne` (migrace) a seznam `ROLE` v `js/interni.js`.
- **Kapitán** = řádek v `kapitani` (tým → člen), vybírá se ve Členové (zatím ručně; v plánu ze STIS).
- Svoje role si nikdo změnit nemůže; roli admin dává/bere jen admin.
- Odebrání člena / zamítnutí registrace: červené tlačítko + potvrzovací okno (`potvrdit()` v `js/interni.js`).

### Registrace a účet
- Registrační odkaz `interni.html?pozvanka=KÓD` (kód v `nastaveni`, jde vygenerovat nový) → výběr jména ze
  soupisky (nebo „Nejsem v seznamu“) + e-mail + heslo → čeká na schválení (červené číslo u „Správa webu“ i u záložky Členové).
- Jméno ze soupisky se vybírá **jen jednou**; opravu dělá správce (Supabase → Table Editor → `clenove`).
- **Profil** (`interni.html#profil`): profilovka (i v kolečkách u hlasování), „Moje statistiky“ (`hrac.html?id=`),
  změna e-mailu a hesla. Přihlášení je jedno pro Interní, Správu i STIS. **Po zavření prohlížeče se odhlásí** (sessionStorage `ttc-clenove`,
  volbu „Zůstat přihlášen“ uživatel nechtěl). Přihlášení platí jen v dané kartě — nová karta / okno
  (i okno Dat ze STIS z bookmarkletu) chce přihlásit znovu.

### Interní
- **Přehled:** co čeká na odpověď v příštích 30 dnech (+ červené číslo), už odpovězené.
- **Zápasy:** všechny zbývající zápasy sezóny z `data/zapasy.json`, filtr týmů. Odpovídá každý, kdo je na soupisce
  týmu (`soupisky`). Karta: termín velký uprostřed, doma/venku + místo s odkazem na mapu, hlasování jako ve WhatsAppu
  (kolečko, profilovky/iniciály, počet, pruh), „Detail“ (kdo může/možná/nemůže/bez odpovědi/bez účtu).
  Kapitán svého týmu (a správce/admin): sestava (upozornění na souběh téhož dne), **přeložení** zápasu
  (`zapasy_zmeny`, odpovědi starší než přeložení se nepočítají), připomenutí/sdílení do WhatsAppu.
- **Tréninky** (tabulka `treninky`): kalendář po měsících (žluté = trénink, šedé = zrušený). Správce/admin:
  „+ Nový trénink“ / klepnutí na den → datum, od–do, opakování (neopakuje se, týdně, každé 2 týdny, vybrané dny)
  do data, místo, poznámka, náhled termínů. V detailu: upravit, zrušit/obnovit, smazat jeden nebo zbytek série (pauza).
- **Ankety:** pro celý klub (správce/admin) nebo pro tým (i kapitán); více možností, uzavření k datu.
- Klíče událostí v `odpovedi`: zápas `z:B-13`, trénink `t:<id>`.
- Obnova na pozadí každých 30 s (nepřekresluje během vyplňování ani s neuloženými změnami).
- Upozornění zatím jen tlačítky „Sdílet / Připomenout ve WhatsAppu“ (žádné e-maily ani push).
- V hlavním menu webu **není** (návštěvníci by klikali) — jen šedý odkaz „Interní“ v patičce.

### Správa webu
- **Aktuality:** text, štítek, datum, připnutí, **více fotek** (titulní ★, odebrat ✕); na webu karta s „📷 N“
  a lightbox s listováním. Editor upravuje jen svoje, správce/admin vše.
- **Fotogalerie:** více fotek najednou do alba podle roku.
- **Informace:** karty sekce „Přijďte si zahrát“ na hlavní stránce — Herna (řádky název/hodnota, adresa pro mapu)
  a nábor (nadpis, text, jméno, funkce, telefon, e-mail). Bez uloženého obsahu zůstává text z `index.html`.
- **Členové:** přehled registrací (kolik z 24 hráčů má účet, kdo chybí), registrační odkaz (kopírovat /
  WhatsApp / nový), čekající na schválení, kapitáni týmů, role, aktualizace soupisek ze STIS do databáze.

---

## Vzhled

- Barvy podle banneru: žlutá `--yellow: #ffe600`, černá `--bg: #000`; červená `--danger` jen pro chyby
  a nebezpečné akce (odebrání člena). Prohra = bílý obrysový štítek, výhra = žlutý.
- Písma **Oswald** (nadpisy, velká písmena) a **Inter** (text), kořenová velikost `18px`.
- Karty se zaoblením 16 px, kulatá tlačítka, průhledná hlavička; Interní/Správa mají vlastní hlavičku
  (`.site--interni`, na mobilu ikony 👤 a ⏻).

---

## Historie (co jsme dělali)

1. Výsledky posledních zápasů — zvýraznění vítěze, větší texty.
2. Oprava parseru výsledku (STIS změnil buňku).
3. Tlačítko výsledku vede na konkrétní zápas.
4. Úpravy webu: mobilní tabulky, nejbližší zápasy, sjednocená tlačítka, logo, banner, menu, patička, štítky
   Výhra/Prohra/Remíza, sekce „Přijďte si zahrát“.
5. Administrace v Supabase: přihlášení, role, aktuality, fotogalerie, alba podle let, fotky u aktualit.
6. Detail hráče (`hrac.html`) a zápis o utkání (`zapas.html`) místo odkazů na STIS.
7. Nový černo-žlutý vzhled podle banneru.
8. Tisk: QR kód (s logem), A5 ke stolům, 2×A5 na A4.
9. STIS zablokoval stahování (18. 11. 2026) → bookmarklet „Poslat na web TTC“, hodinové zpracování, týdenní kontrola.
10. Hráči klubu (`hraci.html`) — jen soupisky A–D (stránka oddílu se nepoužívá).
11. Data ze STIS: filtr, okamžité zpracování po nahrání (spouštěč v Supabase), „Poslat všechno“.
12. Klikací ukázka členské sekce (role, ankety, sestavy, přeložení) k předvedení na Vánočním večírku (později smazána, viz 26).
13. Členská sekce naostro: registrace jedním odkazem se schválením, odpovědi, sestavy, ankety.
14. Karty zápasů jako anketa ve WhatsAppu, výrazný termín, místo s mapou; všechny zápasy sezóny.
15. Administrace sloučena s Interní → **Interní + Správa webu**, víc rolí na člověka, „+ Nový příspěvek“,
    více fotek u aktuality s listováním.
16. Profil (profilovka, statistiky, e-mail, heslo); jméno ze soupisky jen jednou.
17. Červené číslo čekajících registrací; role a kapitáni se ukládají tlačítkem; odebrání s potvrzením.
18. Mobilní menu se zavírá po výběru; tréninky v kalendáři s opakováním jako v Google Kalendáři.
19. Přístup podle rolí: Data ze STIS jen admin; Interní jen hráči klubu; editor mimo klub jen do Správy webu.
20. Úvod: karta „Staňte se součástí TTC Bystřice!“ (Tomáš Bruk, předseda, +420 776 772 200) a její úprava ve
    Správě webu → Informace.
21. Kompletní přepis README.md a nový CLAUDE.md (odkazuje na README).
22. Členové mimo soupisky vidí v Interní Tréninky a klubové Ankety (migrace 11; `plnyClen()` / `maInterni()` / `jsemHost()` v `js/interni.js`).
23. Odhlášení po zavření prohlížeče (bez volby „Zůstat přihlášen“ — na přání uživatele odebrána).
24. „Zapomenuté heslo?“ pod polem Heslo u všech tří přihlášení (`ttcZapomenuteHeslo()` v `js/supabase-config.js`; odkaz z e-mailu vede do Interní na nastavení nového hesla).
25. Odkaz „nové heslo“ z e-mailu nepřihlásí rovnou: obrazovka Nové heslo (2× heslo) → uloží, odhlásí → přihlášení s předvyplněným e-mailem (`ttcObnovaHesla` v `js/supabase-config.js`, drží i po F5; Správa/STIS v tu chvíli přesměrují do Interní).
26. Smazána stará klikací ukázka Interní (`clenove-ukazka.html`, `js/clenove-ukazka.js`).
27. Graphify (MCP, index repozitáře) a Supabase skills v `.claude/skills/` (v `.gitignore` povolena jen tahle podsložka).

---

## Otevřené věci

- **Odpověď STIS** na žádost o povolení stahování / API — pak upravit `fetch()` v `aktualizovat_data.py`.
- **Kontakty a herny soupeřů + kapitáni ze STIS:** uživatel má nahrát stránky „Tým X — adresář soutěže“
  (Data ze STIS → Soupisky); pak podle `data/stis-vzor/adresar-*.html` napsat parser, ukázat kontakty v detailu
  zápasu a kapitány převzít automaticky (místo ručního výběru). Ověřit, že odhadnutá URL adresáře funguje.
- **Skupiny ve WhatsAppu** (TTC Bystřice C, TTC Bystřice D, Anketa TTC Tréninky): návrh tlačítek „Poslat do
  skupiny …“ a „Přehled týdne“ — čeká na rozhodnutí; zjistit, zda mají skupinu i týmy A a B.
- **Upozornění** (e-mail / push do mobilu) — zatím jen WhatsApp tlačítka.
- **Tým A:** v „Informacích o družstvu“ kontakt Radek Šedivý s číslem +420 773 168 698 — ověřit, zda je správné.
- **Data ze STIS jen admin** hlídá zatím jen prohlížeč; případně zamknout i v databázi (politiky `stis_stranky`).
- Případné přejmenování role „Správce klubu“ na „Správce“ (nabídnuto).
- **Fotky hráčů** ručně do `images/hraci/ID.jpg`.
- GitHub Actions hlásí zastaralý Node 20 u `actions/checkout@v4` a `actions/setup-python@v5` (jen varování).
