# TTC Bystřice — web oddílu stolního tenisu

🌐 **Web:** https://sulii01.github.io/TTC_Bystrice/
🔐 **Správa (aktuality, galerie, členové):** https://sulii01.github.io/TTC_Bystrice/sprava.html
📥 **Data ze STIS (nahrávání):** https://sulii01.github.io/TTC_Bystrice/stis-import.html
👥 **Interní (zápasy, tréninky, ankety):** https://sulii01.github.io/TTC_Bystrice/interni.html
📦 **Repozitář:** https://github.com/Sulii01/TTC_Bystrice

Klubový web TTC Bystřice (Bystřice nad Olší, OSST Frýdek-Místek, ID oddílu na STIS `420802047`),
4 družstva mužů A–D. Statický web na **GitHub Pages** (větev `main`), data o soutěžích ze systému
**STIS ČAST** (stis.ping-pong.cz), aktuality/galerie/uživatelé v **Supabase**.
Podrobné poznámky pro správce jsou v `zapisky.md` (sekce 1–14).

---

## Pravidla pro práci v tomto repozitáři

- **Jazyk:** web, texty, komentáře v kódu, commity i PR **česky**. S uživatelem komunikovat česky,
  srozumitelně (není programátor), s konkrétními kroky klikání.
- **Postup změn:** dokud web není v plném provozu, změny jdou **rovnou do `main`** (bez PR — přání uživatele 12/2026).
  Web se nasadí z `main` (GitHub Pages, 1–3 min).
- **GitHub:** přes `gh api` (REST). GraphQL / `gh pr` nefungují.
- **Cache:** při změně CSS/JS zvednout číslo verze `?v=N` u **všech** `<link>`/`<script>` ve všech `*.html`
  (aktuálně `v=37`), jinak uživatel vidí starou verzi (GitHub Pages cachuje ~10 min, HTML i déle).
- **Ověřování:** před nasazením vždy otestovat v Chromiu (Playwright, `/opt/pw-browsers/chromium`)
  na šířce 1280 i 390 px, kontrolovat chyby v konzoli a vodorovné přetékání (`scrollWidth`).
  Na STIS ani na Supabase se z vývojového prostředí **nedostaneme** (proxy je blokuje) — testuje se
  proti zkušebním náhradám (Playwright `route`) a se vzorky stránek STIS z historie gitu
  (commity `1a13a9b` hráči/soupiska, `207acdb` zápisy).
- **STIS neobcházet:** STIS od 18. 11. 2026 blokuje automatické stahování. **Nikdy** ochranu neobcházet
  (žádný headless prohlížeč, maskování, neoficiální API). Data jen přes tlačítko „Poslat na web TTC“
  (člověk otevře stránku ve svém prohlížeči) nebo po případném souhlasu STIS (e-mail s žádostí odeslán/připraven).
- **Odkazy na STIS** jen na stránkách týmů (tabulka, rozpis, sestava, „Otevřít na STIS“), v přehledu
  Data ze STIS, v patičce a u „Živé rozlosování na STIS“. Na stránkách hráčů a zápisů ne.
- **Tajné údaje:** do repozitáře patří jen veřejný Supabase klíč `sb_publishable_…`. Nikdy `sb_secret_…`.
- **Změny databáze** = nový soubor `supabase/migrace-NN-….sql` (idempotentní) + upravit `schema.sql`;
  uživatel ho spustí v Supabase SQL Editoru. Nasazovat kód, který migraci potřebuje, až **po** jejím spuštění.

---

## Struktura

| Soubor / složka | Co to je |
|---|---|
| `index.html` | hlavní stránka: úvod, aktuality (Supabase), výsledky posledních zápasů, nejbližší zápasy, naše týmy, tabulky soutěží, „Přijďte si zahrát“, fotogalerie |
| `tym-a.html` … `tym-d.html` | stránky družstev: info, tabulka, rozpis (skóre → `zapas.html`), sestava (jména → `hrac.html`) |
| `hrac.html` + `js/hrac.js` | detail hráče (`?id=`): STR, graf (Chart.js 4.4.1), nejcennější výhry, bilance, historie sezón, zápasy, statistika soupeřů, fotka `images/hraci/ID.jpg` |
| `hraci.html` + `js/hraci.js` | přehled všech hráčů klubu (z `data/hraci/index.json`), filtr A–D |
| `zapas.html` + `js/zapas.js` | zápis o utkání (`?id=` utkání): výsledek, hry se sety, statistika hráčů |
| `galerie.html` | fotogalerie — alba podle let (`?rok=`), data ze Supabase |
| `sprava.html` + `js/sprava.js` | **Správa**: aktuality (více fotek), fotogalerie, odkaz na Data ze STIS, Členové (vykresluje `js/interni.js`), „+ Nový příspěvek“ = `sprava.html#novy` |
| `interni-hlavicka.js` | hlavička Interní/Správy: logo vlevo, vpravo „+ Nový příspěvek“, „Správa webu“, „Profil“ (`interni.html#profil`), „Odhlásit“ podle rolí |
| `admin.html`, `clenove.html` | jen přesměrování na `sprava.html` / `interni.html` (staré odkazy a registrační odkazy) |
| `stis-import.html` + `js/stis-import.js` | Data ze STIS: tlačítko (bookmarklet) „Poslat na web TTC“ + přehled stránek k nahrání |
| `js/obsah.js` | načítání aktualit a fotek ze Supabase na veřejné stránky |
| `js/main.js` | menu, lightbox galerie, označení proběhlých „nejbližších zápasů“ |
| `js/supabase-config.js` | URL projektu + veřejný klíč Supabase, názvy bucketů |
| `css/style.css` | celý vzhled (barvy v `:root`) |
| `aktualizovat_data.py` | zpracování dat ze STIS → HTML stránky a `data/*.json` |
| `stis_hraci.py`, `stis_zapisy.py` | parsery stránky hráče a zápisu o utkání |
| `data/hraci/ID.json`, `index.json` | data hráčů (generuje skript) |
| `data/zapisy/ID.json`, `index.json` | zápisy o utkání (generuje skript) |
| `data/stis-potreba.json` | seznam stránek STIS k nahrání (generuje skript) |
| `supabase/` | `schema.sql` + migrace 01 (alba), 02 (fotky aktualit), 03 (stránky ze STIS), 04 (okamžité zpracování), 05 (členská sekce), 06 (více rolí, více fotek), 07 (profilovky, jméno jen jednou), 08 (tréninky v kalendáři), 09 (Interní jen pro hráče klubu), 10 (upravitelné texty webu) |
| `tisk/` | tiskové předlohy: A5 ke stolům, 2×A5 na A4, QR kódy (SVG/PNG/EPS) v `tisk/qr/` |
| `images/` | `Logo.png` (průhledné), `Banner-bez-textu.jpg`, `hraci/` (fotky hráčů, ručně) |
| `.github/workflows/` | `aktualizovat-data.yml` (každou hodinu), `supabase-probuzeni.yml` (každé 3 dny) |
| `interni.html` + `js/interni.js` | **Interní** (dřív „Pro členy“): registrace přes odkaz `?pozvanka=KÓD`, odpovědi na zápasy (z `data/zapasy.json`) a tréninky, sestavy, přeložení, ankety, správa členů (role, kapitáni, rozvrh tréninků) |
| `data/zapasy.json` | zápasy všech týmů z rozpisu (generuje skript, klíč `B-13` = tým + kolo) |
| `clenove-ukazka.html` + `js/clenove-ukazka.js` | **klikací ukázka** členské sekce (ankety na zápasy/tréninky, sestavy) — jen návrh, vymyšlená data, nic neukládá, není v menu |
| `zapisky.md` | podrobný návod pro správce webu |

Generované části HTML jsou mezi značkami `<!-- DATA:XXX:START -->` … `<!-- DATA:XXX:END -->` —
skript přepisuje jen obsah mezi nimi (TABULKA, ROZPIS, SOUPISKA, VYSLEDKY:A–D, NEJBLIZSI:A–D,
TABULKA:A–D, STAV). Ručně se mezi nimi neupravuje.

---

## Data ze STIS (jak to funguje teď)

1. STIS od 18. 11. 2026 automatické stahování blokuje (vrací prázdnou stránku, kód 203).
2. Admin/editor v `stis-import.html` jednou přetáhne do záložek tlačítko **⇪ Poslat na web TTC** (bookmarklet).
3. Na stránce STIS klikne na záložku → bookmarklet znovu načte **právě otevřenou** stránku (1 požadavek),
   zkomprimuje (gzip+base64), otevře okno `stis-import.html` a pošle ji `postMessage`
   (kontrola původu `https://stis.ping-pong.cz`). Okno ji uloží do Supabase `stis_stranky`
   (klíč např. `tabulka/6722`, `los/6722/66623`, `soupiska/6722`, `hrac/43941`, `zapis/672666`, `oddil/420802047`).
4. Uložení do `stis_stranky` spustí v databázi spouštěč (migrace 04, `pg_net` + klíč GitHubu v Supabase Vault
   `github_token`, jen „Actions: write“), který přes GitHub API hned spustí `aktualizovat-data.yml`
   (na webu za 2–3 min). Navíc běží **každou hodinu** jako záloha (GitHub plánované běhy často vynechává): `aktualizovat_data.py` načte nahrané
   stránky (`fetch()` čte z Supabase místo STIS), zpracuje je stejně jako dřív a commitne změny.
5. **Každé pondělí** (`41 6 * * 1`, `TTC_KONTROLA_STARI=1`) kontrola: tabulky/rozpisy starší než 10 dní
   → běh skončí chybou → GitHub pošle e-mail.
5b. **„Poslat všechno“:** po odeslání jedné stránky nabídne okno tlačítko „Poslat i všechny ostatní potřebné
   stránky“ — okno požádá kartu STIS (`postMessage` `ttc-stahni`, jen cesty na STIS), ta postupně načte stránky
   ze seznamu k nahrání (1 stránka / 3 s, max. 60, jen na kliknutí) a pošle je zpět k uložení. Bookmarklet `verze: 2`
   — po změně jeho kódu musí uživatel tlačítko znovu přetáhnout do záložek.
6. Přehled v `stis-import.html` ukazuje jen stránky k nahrání (nenahrané nebo starší než 4 dny);
   „na webu“ = zápis je na webu z doby před blokací (netřeba nahrávat).

Klíče stránek musí odpovídat ve **dvou místech**: `klic_stranky()` v `aktualizovat_data.py`
a `klicStranky()` v `js/stis-import.js`.

Vyzkoušeno a **nefunguje**: vložení STIS do webu přes `iframe` (okno zůstane prázdné, i s `?nuser=1`).

---

## Supabase (projekt `ttc-bystrice`)

- URL `https://fptbjlorsntkhvxwipbk.supabase.co`, klíč `sb_publishable_CSbr0yhY2wwplXYcohfMfQ_URL_W_e0` (veřejný).
- Tabulky: `aktuality` (vč. `foto`), `galerie` (vč. `rok`), `role_uzivatelu` (`admin`/`editor`),
  `stis_stranky`. Storage buckety `galerie`, `aktuality` (veřejné pro čtení).
- Oprávnění řeší RLS: čte každý; editor přidává a upravuje/maže jen svoje; admin vše.
  `stis_stranky`: nahrávat smí admin i editor, mazat admin.
- Uživatele vytváří správce v Supabase (Authentication → Add user, Auto Confirm) + řádek v `role_uzivatelu`
  (SQL v `zapisky.md` sekce 9). Registrace je vypnutá. Zatím jediný uživatel: správce (admin).
- Přihlášení v administraci: jen `sessionStorage` (po zavření prohlížeče odhlášení), odhlášení po
  30 min nečinnosti (`NECINNOST_MIN` v `js/admin.js` a `js/stis-import.js`).
- Bezplatný projekt se po 7 dnech bez aktivity uspí → `supabase-probuzeni.yml` se připojí každé 3 dny
  (a ověří sloupce `galerie.rok`, `aktuality.foto`).
- Fotky se před nahráním zmenšují v prohlížeči na max. 1600 px (JPEG).

---

## Vzhled

- Barvy podle banneru: sytá žlutá `--yellow: #ffe600`, čistá černá `--bg: #000`; žádná červená
  (kromě `--danger` pro chyby/mazání v administraci). Prohra = bílý obrysový štítek, výhra = žlutý.
- Písma: **Oswald** (nadpisy, velká písmena), **Inter** (text). Kořenová velikost `18px`.
- Karty se zaoblením 16 px, jemný rámeček, po najetí žlutý obrys; kulatá tlačítka; průhledná hlavička.
- Logo `images/Logo.png` (vyříznuté z JPG), banner `images/Banner-bez-textu.jpg`
  (na mobilu posunutý na hráče, za textem ztmavení).

---

## Historie (co jsme dělali)

1. **Výsledky posledních zápasů** — zvýraznění vítěze (žluté skóre, tučně), názvy týmů se nedělí,
   skryté „tipy pro správce“, větší texty.
2. **Oprava parseru výsledku** (STIS změnil buňku → vypisoval se detail zápasu místo skóre);
   workflow jen nad `main`, `__pycache__` do `.gitignore`.
3. **Tlačítko výsledku** vede na konkrétní zápas.
4. **Úpravy webu:** mobilní tabulky, nejbližší zápasy pod sebou, sjednocená tlačítka, logo bez pozadí,
   banner bez useknutého textu, jednotné menu a patička, rozpis se štítky Výhra/Prohra/Remíza,
   sekce „Přijďte si zahrát“.
5. **Administrace (Supabase):** přihlášení, role, aktuality, fotogalerie; později **alba podle let**,
   **fotky u aktualit**, automatické odhlášení, textové pole jen do výšky.
6. **Detail hráče** (`hrac.html`) se vším ze STIS vč. grafu; **zápis o utkání** (`zapas.html`) místo odkazů na STIS.
7. **Nový vzhled** černo-žlutý podle banneru, modernější design; patička bez sloupce týmů.
8. **Tisk:** QR kód na web (vlastní, statický, s logem, korekce H), list A5 ke stolům, 2×A5 na A4.
9. **STIS zablokoval stahování (18. 11. 2026):** nejdřív chyba + e-mail při blokaci, pak náhrada
   tlačítkem „Poslat na web TTC“ + hodinové zpracování + týdenní kontrola stáří;
   pokus o vložení STIS (iframe) nefunguje → odstraněn.
10. **Hráči klubu** (`hraci.html`). Hráči = jen ti ze soupisek A–D (24). Stránka oddílu na STIS uvádí i 7 dalších
    registrovaných hráčů mimo soupisky — na přání uživatele (12/2026) se **nepoužívá**.

11. **Filtr na stránce Data ze STIS** (druh stránky, tým) a **okamžité zpracování** po nahrání (spouštěč v Supabase).
12. **„Poslat všechno“ jedním kliknutím** (bookmarklet v2, postupné nahrání všech potřebných stránek).
13. **Členská sekce** (`clenove.html`): účty přes registrační odkaz, ankety na zápasy a tréninky, sestavy, přeložení, ankety, role.
14. **Interní + Správa**: administrace sloučená se členskou sekcí, více rolí na člověka, „+ Nový příspěvek“, více fotek u aktuality s listováním.

## Interní a Správa (interni.html, sprava.html)

- Role v tabulce `clenove.role` jsou **seznam** (migrace 06) — člověk může mít víc rolí: `admin`, `spravce`, `editor`
  (prázdný = člen). Kapitán = řádek v `kapitani` (tým → user). Nová role = rozšířit kontrolu `clenove_role_platne`
  (migrace) a seznam `ROLE` v `js/interni.js`. `moje_role()` (aktuality, galerie, STIS) bere role z `clenove`:
  admin/správce → 'admin', editor → 'editor'; `role_uzivatelu` zůstává jen jako záloha.
- **Kdo smí do Interní** (migrace 09, `je_clen()`): schválený účet s `hrac_id` (hráč ze soupisky) nebo správce/admin.
  Editor mimo klub („Nejsem v seznamu“) smí jen do Správy webu; v Interní uvidí jen svůj profil, navbar mu Interní
  nenabízí. Jméno ze soupisky si po schválení sám přiřadit nesmí (RPC `registrovat_clena`), jen správce/admin.
- Záložky Správy webu: admin = Aktuality, Fotogalerie, Data ze STIS, Informace, Členové; správce = Aktuality,
  Fotogalerie, Informace, Členové; editor = Aktuality, Fotogalerie. **Informace** = karty sekce „Přijďte si zahrát“
  na hlavní stránce (tabulka `obsah_webu`, klíč `prijdte`, migrace 10; `js/obsah.js` je přepíše, jinak zůstane HTML). `stis-import.html` pustí jen admina (kontrola v prohlížeči).
- **Profil** (`interni.html#profil`): profilovka (úložiště `profily/<user_id>/…`, RPC `nastavit_profilovku`, ukazuje se
  i v kolečkách u hlasování), odkaz „Moje statistiky“ (`hrac.html?id=`), e-mail a heslo (`auth.updateUser`).
  Jméno ze soupisky se vybírá **jen jednou** (RPC `registrovat_clena` další změnu odmítne, migrace 07).
- Jedno přihlášení pro Interní, Správu i Data ze STIS: `window.ttcSupabase()` v `js/supabase-config.js`
  (localStorage, klíč `ttc-clenove`). Dřívější odhlašování administrace po 30 min je zrušené.
- Aktuality: `aktuality.fotky` (seznam, první = titulní, `foto` = kopie první kvůli kompatibilitě); na webu
  karta s „📷 N“ a lightbox s listováním (`js/main.js`, platí i pro fotogalerii).
  Kdo je na soupisce týmu (`soupisky`, kopie ze STIS), odpovídá na jeho zápasy; tréninky a ankety všichni.
- Pravidla hlídá RLS (funkce `je_clen`, `ridi_klub`, `moje_tymy`, `je_kapitan`, `vidi_tym`, `ridi_tym`);
  správce nesmí měnit roli admin (trigger `hlidat_roli_admin`). Otestováno v PostgreSQL (role, čekající, cizí tým).
- Registrace: odkaz `clenove.html?pozvanka=KÓD` (kód v `nastaveni`), `auth.signUp` → RPC `registrovat_clena`
  → čeká na schválení. V Supabase musí být zapnuté „Allow new users to sign up“ a vypnuté „Confirm email“.
- Klíče událostí: zápas `z:B-13`, trénink `t:<id>`. Přeložení = `zapasy_zmeny` (odpovědi starší než
  přeložení se nepočítají). **Tréninky** = tabulka `treninky` (migrace 08): každý termín jeden řádek (datum, od–do,
  místo, poznámka, zrušeno, `serie` pro opakované). V Interní → Tréninky kalendář po měsících a „+ Nový trénink“
  (neopakuje se / týdně / každé 2 týdny / vybrané dny, do data). Starý rozvrh `nastaveni.treninky` a `treninky_zmeny` se nepoužívají.
- Upozornění zatím jen přes tlačítka „Sdílet / Připomenout ve WhatsAppu“ (žádné e-maily ani push).
- Obnova na pozadí: každých 30 s a po návratu na kartu se data načtou znovu; překreslí se jen při změně
  a ne během vyplňování (rozepsaný text, fokus ve formuláři, rozbalené `<details>`).
- Přihlášení členů v `localStorage` (klíč `ttc-clenove`) — zůstanou přihlášení; administrace má svoje.
- Záměrně **není v hlavním menu** (návštěvníci by na ni klikali) — jen nenápadný odkaz „Interní“ v patičce;
  členové chodí přes odkaz / záložku / ikonu na ploše mobilu.

## Otevřené věci

- **Žádost STIS** o povolení automatického stahování / API — e-mail připraven (text v historii konverzace);
  po odpovědi upravit `fetch()` v `aktualizovat_data.py`.
- **Fotky hráčů** — uživatel je bude přidávat ručně do `images/hraci/ID.jpg`.
- **Tréninky a adresa herny** — v `index.html` (sekce „Přijďte si zahrát“) zakomentovaná místa na doplnění.
- GitHub Actions hlásí zastaralý Node 20 u `actions/checkout@v4` a `actions/setup-python@v5` (jen varování).
