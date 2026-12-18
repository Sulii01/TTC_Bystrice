# TTC Bystřice — poznámky k webu

Tento soubor shrnuje vše podstatné o webu klubu, aby se v tom šlo kdykoliv později
zorientovat (i po delší pauze nebo s pomocí někoho jiného).

---

## 1. Co web je

Čistě **statický web** (HTML + CSS + JS, žádný server, žádná databáze). Dá se otevřít
přímo dvojklikem na `index.html`, nebo nahrát na libovolný webhosting (stačí prostý
"nahrát soubory" hosting, není potřeba PHP/Node/cokoliv serverového).

Titulek webu (v záložce prohlížeče): **TTC Bystřice**.

---

## 2. Struktura souborů

```
TTC_Bystrice/
├── index.html              hlavní stránka
├── tym-a.html               detail týmu A (Okresní přebor)
├── tym-b.html               detail týmu B (Okresní soutěž 1. třídy)
├── tym-c.html               detail týmu C (Okresní soutěž 4. třídy)
├── tym-d.html               detail týmu D (Okresní soutěž 5. třídy)
├── galerie.html              fotogalerie (tréninky, zápasy)
├── aktualizovat_data.py      skript, který stahuje aktuální data ze STIS
├── zapisky.md                 tento soubor
├── css/
│   └── style.css             veškerý vzhled webu (barvy, velikosti, rozvržení)
├── js/
│   └── main.js                mobilní menu + zvětšování fotek v galerii
└── images/
    ├── Logo.jpg               klubové logo
    ├── Banner.jpg              banner (pozadí úvodní sekce)
    └── galerie/                sem se nahrávají fotky do galerie
```

Žádný soubor nikdy nemažte, pokud si nejste jistí, k čemu slouží — hlavně
`aktualizovat_data.py` je "chytrý" a upravuje ostatní soubory za vás (viz níže).

---

## 3. Vzhled — barvy, velikost textu, logo

Všechno vizuální je v jednom souboru: **`css/style.css`**.

### Barvy
Na začátku souboru (`:root { ... }`) jsou definované barvy jako proměnné — sytá žlutá
a čistá černá podle klubového banneru:

```css
--bg:            #000000;   /* černé pozadí stránky */
--card:          #111111;   /* pozadí karet/boxů */
--yellow:        #ffe600;   /* hlavní sytá žlutá z banneru */
--white:         #ffffff;   /* text */
--danger:        #ff5c5c;   /* jen chybové hlášky a mazání v administraci */
```
Změnou těchto hodnot se barva projeví na celém webu najednou.

### Velikost textu
```css
:root{
  ...
  font-size: 19px;   /* základní velikost textu celého webu */
}
```
Většina textů na webu je v jednotce `rem`, takže **tohle jedno číslo přeškáluje téměř
všechen text na webu naráz**. Zvyšte/snižte podle potřeby.

### Velikost loga
```css
.brand img{ height: 82px; }         /* logo v hlavičce (nahoře) */
.footer__brand img{ height: 64px; } /* logo v patičce (dole) */
```

---

## 4. Struktura webu — co je kde

### Hlavní stránka (`index.html`)
1. **Hlavička** — logo, název, menu (Domů / Aktuality / Výsledky / Nejbližší zápas / Týmy / Galerie / Kontakt)
2. **Hero sekce** — banner na pozadí, název klubu
3. **Aktuality** — 3 ukázkové karty, momentálně obecné texty (klidně přepište za reálné novinky)
4. **Výsledky posledních zápasů** — karta pro každý tým (A/B/C/D), doplňuje se automaticky skriptem
5. **Nejbližší zápas** — jedna karta s nejbližším utkáním napříč všemi týmy, doplňuje se automaticky
6. **Naše týmy** — 4 klikací karty vedoucí na detail týmu
7. **Tabulky soutěží** — přehledové odkazy na detail týmů
8. **Fotogalerie** — náhled + odkaz na `galerie.html`
9. **Patička** — kontakt, odkazy, sociální sítě

### Stránka týmu (`tym-a.html`, `tym-b.html`, `tym-c.html`, `tym-d.html`)
- Info o družstvu (organizační pracovník, kontakt, herna, míčky, stoly)
- Odkazy na živá data STIS
- Tabulka soutěže (doplňuje se automaticky skriptem)
- Rozpis utkání (doplňuje se automaticky skriptem)
- Sestava týmu / soupiska (doplňuje se automaticky skriptem)

### Galerie (`galerie.html`)
Mřížka fotek s možností kliknutím zvětšit (tzv. lightbox). Zatím prázdná — čeká na
první fotky.

**Jak přidat fotky:**
1. Nahrajte obrázek do `images/galerie/` (např. `images/galerie/2026-09-zapas-a.jpg`)
2. V `galerie.html` zkopírujte tento blok a upravte cestu a popisek:
   ```html
   <figure class="gallery-item">
     <img src="images/galerie/nazev-souboru.jpg" alt="Popis fotky">
     <figcaption>Trénink — srpen 2026</figcaption>
   </figure>
   ```
3. Pokud přidáváte první fotky vůbec, klidně smažte `<div class="gallery-empty">...</div>`
   (to je jen hláška "zatím žádné fotky").

Stejný princip platí i pro menší náhled galerie přímo na hlavní stránce (`index.html`,
sekce `id="galerie"`).

---

## 5. Reálná data klubu (ověřeno na stis.ping-pong.cz)

TTC Bystřice = Bystřice nad Olší, okres Frýdek-Místek, Moravskoslezský kraj.

- **Oddíl STIS:** 420802047, svaz 420802 (OSST Frýdek-Místek), ročník 2026 (sezóna 2026/2027)
- **Herna:** ZŠ Bystřice
- **Klubový web:** ttc-bystrice.cz
- **Klubový e-mail:** ttc.bystrice@seznam.cz, telefon +420 776 772 200 (Tomáš Bruk, předseda klubu)
- **Organizační pracovník klubu:** Tomáš Bruk

| Tým | Soutěž | STIS soutěž | STIS družstvo | Organizační pracovník (STIS) |
|---|---|---|---|---|
| A | Okresní přebor | soutez-6722 | druzstvo-66623 | Radek Šedivý |
| B | Okresní soutěž 1. třídy | soutez-6723 | druzstvo-66625 | Tomáš Bruk |
| C | Okresní soutěž 4. třídy | soutez-6726 | druzstvo-66628 | Marek Blahoňovský |
| D | Okresní soutěž 5. třídy | soutez-6727 | druzstvo-66629 | Robert Ebr |

> Pozn.: STIS eviduje u každého družstva svého vlastního "organizačního pracovníka"
> (kontaktní osobu STK pro danou soutěž) — to je jiná role než celkový organizační
> pracovník klubu (Tomáš Bruk), který je uvedený v patičce webu.

K srpnu 2026 STIS pro sezónu 2026/2027 ještě neměl zveřejněné rozlosování ani tabulky
(sezóna ještě nezačala) — proto web na těchto místech ukazuje poctivé "zatím není
k dispozici" hlášky s odkazem na živý STIS, místo vymyšlených dat.

---

## 6. Automatická aktualizace dat — `aktualizovat_data.py`

Web sám o sobě nic ze STIS netahá (je to statický web bez serveru). Místo ručního
přepisování HTML slouží tento skript.

### Jak spustit
Potřeba je jen běžný Python 3 (žádné další knihovny se neinstalují):
```
python aktualizovat_data.py
```
Spouští se z hlavní složky webu (tam, kde je i `index.html`).

### Co dělá
Stáhne ze STIS pro všechny 4 týmy:
- **tabulku soutěže** → doplní do `tym-X.html`
- **rozpis a výsledky utkání** → doplní do `tym-X.html`
- **soupisku družstva** → doplní do `tym-X.html`

A na `index.html` doplní:
- **výsledek posledního odehraného zápasu** pro každý tým
- **nejbližší nadcházející zápas** napříč všemi týmy

### Jak to dělá bezpečně
Skript v HTML souborech hledá dvojice značek:
```html
<!-- DATA:TABULKA:START -->
...
<!-- DATA:TABULKA:END -->
```
a přepisuje **pouze obsah mezi nimi**. Zbytek stránky (vzhled, texty, odkazy) se nikdy
nedotkne. Pokud STIS pro danou soutěž ještě nemá žádná data (typicky před začátkem
sezóny), skript danou sekci **vůbec nezmění** — nechá tam pěkné "zatím není k dispozici"
hlášení.

### Na příští sezónu
Až STIS otevře nový ročník (obvykle na podzim), je potřeba v hlavičce skriptu upravit:
```python
ROCNIK = "2026"   # <- změnit na nové číslo ročníku

TEAMS = [
    {"letter": "A", ..., "soutez": "6722", "druzstvo": "66623", ...},
    ...
]
```
Nová čísla `soutez` a `druzstvo` najdete v adrese, když si na stis.ping-pong.cz otevřete
stránku vašeho družstva (např. `.../soutez-6722/druzstvo-66623`).

---

## 7. Co je v tuto chvíli jen "placeholder" (čeká na doplnění)

- **Aktuality a fotogalerie** se už needitují v HTML — přidávají se přes administraci webu
  (viz bod 9 níže)
- **Tabulky, rozpisy, soupisky** — doplní se automaticky spuštěním
  `aktualizovat_data.py`, jakmile STIS zveřejní data pro sezónu 2026/2027

---

## 8. Drobné technické poznámky ke STIS (pro budoucí ladění)

Pro případ, že by bylo potřeba skript `aktualizovat_data.py` v budoucnu opravovat nebo
rozšiřovat (např. STIS změní strukturu stránek):

1. **STIS vyžaduje "session handshake"** — první požadavek na stránku vrátí jen
   prázdnou "gate" stránku (pár set bajtů). Přidáním `?nuser=1` k adrese server vrátí
   skutečný obsah a od té chvíle je session platná i pro ostatní stránky.
2. **STIS míchá kódování** — část stránky (statické texty) je Windows-1250, ale data
   z databáze (jména, výsledky) jsou UTF-8, v jedné a téže odpovědi. Skript to řeší
   funkcí `decode_mixed()`, která bajty dekóduje po částech podle toho, co dává smysl.
3. **Tabulka soutěže** je na stránce STIS schovaná jako JSON v `<script>` tagu
   (`var initTabData = "..."`), zakódovaný dvakrát za sebou — proto `json.loads()`
   volané dvakrát.
4. **Rozpis/výsledky** jsou naopak normální HTML tabulka, jen buňka s výsledkem
   obsahuje schovaný atribut s detailem zápasu, který je potřeba parsovat opatrně.

---

## 9. Administrace aktualit a fotogalerie (Supabase)

Aktuality a fotky se přidávají přímo na webu na stránce **`sprava.html`** (Správa)
(odkaz „Administrace“ je dole v patičce každé stránky). Data se ukládají do
bezplatné služby **Supabase** (projekt `ttc-bystrice`, přihlašuje se do ní jen
správce webu na supabase.com).

### Role
| Role | Co smí |
|---|---|
| `admin` | vše — přidávat, upravovat a mazat i cizí aktuality a fotky |
| `editor` | přidávat; upravovat a mazat jen svoje aktuality a fotky |

Oprávnění hlídá přímo databáze (soubor `supabase/schema.sql`), ne jen web.

### Přidání nového uživatele
1. Supabase → **Authentication → Users → Add user → Create new user**.
2. Vyplňte e-mail a heslo, zaškrtněte **Auto Confirm User** a klikněte na *Create user*.
3. Supabase → **SQL Editor → New query**, vložte (upravte e-mail, roli a jméno) a dejte *Run*:
   ```sql
   insert into public.role_uzivatelu (user_id, role, jmeno)
   select id, 'editor', 'Jan Novák' from auth.users where email = 'jan.novak@email.cz'
   on conflict (user_id) do update set role = excluded.role, jmeno = excluded.jmeno;
   ```
   (`'editor'` nahraďte `'admin'`, pokud má mít plná práva.)
4. Pošlete mu adresu `https://sulii01.github.io/TTC_Bystrice/sprava.html`, e-mail a heslo.
   Po přihlášení si heslo může sám změnit tlačítkem **Změnit heslo**.

### Odebrání přístupu / změna hesla
- Odebrat přístup: Supabase → Authentication → Users → u uživatele **⋮ → Delete user**
  (jeho role se smaže automaticky; jeho aktuality a fotky na webu zůstanou).
- Jen zakázat úpravy, ale účet nechat: v SQL Editoru
  `delete from public.role_uzivatelu where user_id = (select id from auth.users where email = 'jan.novak@email.cz');`
- Zapomenuté heslo: Authentication → Users → u uživatele **⋮ → Edit / Reset password**
  (nebo uživatele smažte a vytvořte znovu s novým heslem).
- Kdo má jakou roli:
  `select u.email, r.role, r.jmeno from public.role_uzivatelu r join auth.users u on u.id = r.user_id;`

### Bezpečnost přihlášení
- Přihlášení do administrace platí jen v otevřené kartě prohlížeče — po zavření
  karty nebo prohlížeče je potřeba se přihlásit znovu.
- Po **30 minutách nečinnosti** (bez pohybu myši, psaní nebo dotyku) se administrace
  sama odhlásí. Délku jde změnit v `js/admin.js` (`NECINNOST_MIN`).

### Důležité nastavení (udělat jednou)
- Authentication → **Sign In / Providers** → vypnout **Allow new users to sign up**
  (jinak by si účet mohl založit kdokoliv; bez role by sice nic nesměl, ale nechceme to).
- Tajný klíč (`sb_secret_…`) a heslo k databázi **nikdy nikomu neposílejte a nedávejte do webu**.
  Do webu patří jen veřejný klíč `sb_publishable_…` (soubor `js/supabase-config.js`).

### Jak to funguje technicky
- `js/supabase-config.js` — adresa projektu a veřejný klíč.
- `js/obsah.js` — na hlavní stránce a v galerii načte aktuality a fotky z databáze.
- `sprava.html` + `js/sprava.js` — Správa (dřív administrace).
- K aktualitě jde přidat **fotku** (nepovinně): nahraje se do úložiště Supabase
  (Storage → bucket `aktuality`), na webu se ukáže nahoře v kartě aktuality a po kliknutí
  se zvětší. Při úpravě aktuality jde fotku vyměnit nebo odebrat.
- Fotogalerie je rozdělená do **alb podle let**: při nahrávání se vybere rok (album),
  u nahrané fotky jde rok později změnit (tlačítko Uložit). Stránka `galerie.html`
  ukazuje přehled alb, `galerie.html?rok=2026` fotky daného roku. Hlavní stránka
  ukazuje 8 naposledy přidaných fotek bez ohledu na rok.
- Fotky se před nahráním v prohlížeči zmenší na max. 1600 px (JPEG) a ukládají se
  do úložiště Supabase (Storage → bucket `galerie`).
- `.github/workflows/supabase-probuzeni.yml` — každé 3 dny se připojí k databázi,
  aby se bezplatný projekt neuspal (uspí se po 7 dnech bez aktivity).

---

## 10. Detail hráče (hrac.html)

Jména na soupiskách týmů jsou odkazy na **`hrac.html?id=ID`** (ID hráče na STIS).
Stránka ukazuje vše ze stránky hráče na STIS: aktuální sezónu (bilance, STR,
družstva), graf vývoje STR s výběrem sezóny, nejcennější výhry, bilanci dvouher
po sezónách, historii sezón, všechny zápasy po sezónách a statistiku soupeřů.

- Data stahuje `aktualizovat_data.py` (spolu s tabulkami a výsledky) pro každého
  hráče ze soupisek A–D a ukládá je do `data/hraci/ID.json`. Parsování stránky
  hráče je v souboru `stis_hraci.py`.
- Když STIS stránku hráče zrovna nevrátí, zůstanou jeho předchozí data.
- Graf kreslí knihovna Chart.js (načítá se z cdn.jsdelivr.net).
- **Fotka hráče** se přidává ručně do repozitáře jako `images/hraci/ID.jpg`
  (ID = číslo v adrese `hrac.html?id=…`), návod je v `images/hraci/JAK-PRIDAT-FOTKU.txt`.
  Dokud fotka chybí, ukazuje se prázdné pole „Fotka zatím není“.

---

## 11. Zápis o utkání (zapas.html)

Výsledky zápasů (karty „Výsledky posledních zápasů“ na hlavní stránce, skóre v rozpisu
na stránkách týmů, výsledky na stránce hráče) vedou na **`zapas.html?id=ID`** — vlastní
zápis o utkání na webu: celkový výsledek (body, sady, míčky, vítěz), místo a čas,
všechny hry se sety a průběžným skóre a statistika jednotlivých hráčů.

- Zápisy stahuje `aktualizovat_data.py` pro všechna odehraná utkání našich družstev
  do `data/zapisy/ID.json` (parsování je v `stis_zapisy.py`); `data/zapisy/index.json`
  je seznam dostupných zápisů.
- Zápisy starší než 14 dní se znovu nestahují (už se nemění).
- Odkazy na STIS zůstávají jen na stránkách týmů (tabulka, rozpis, sestava) a u tlačítka
  „Živé rozlosování na STIS“.

---

## 12. Data ze STIS od listopadu 2026 (tlačítko „Poslat na web TTC“)

STIS od 18. 11. 2026 nedovoluje automatické stahování, proto skript `aktualizovat_data.py`
už STIS sám nestahuje. Stránky STIS nahrává admin/editor ze svého prohlížeče:

1. Administrace → **Data ze STIS** (`stis-import.html`). Tam je jednou potřeba přetáhnout
   tlačítko **⇪ Poslat na web TTC** do lišty záložek prohlížeče.
2. V seznamu na té stránce kliknout na **Otevřít na STIS**, na stránce STIS kliknout na
   záložku **⇪ Poslat na web TTC** → otevře se okno, které stránku uloží do Supabase
   (tabulka `stis_stranky`, viz `supabase/migrace-03-stranky-ze-stis.sql`).
3. Automatická aktualizace (GitHub Actions) běží **každou hodinu** a nahrané stránky zpracuje
   stejně jako dřív (tabulky, rozpis, výsledky, soupisky, zápisy, hráči).
4. Každé **pondělí ráno** kontroluje, jestli tabulky a rozpisy někdo nahrál v posledních
   10 dnech; když ne, běh skončí chybou a GitHub pošle e-mail.

Stačí jednou týdně nahrát oddíl „Každý týden“ (4 rozpisy + 4 tabulky); zápisy nových zápasů,
soupisky a stránky hráčů podle potřeby. Přehled toho, co je potřeba, je přímo na stránce
Data ze STIS (`data/stis-potreba.json`).

Vložit stránky STIS přímo do webu (iframe) nejde — STIS to nedovoluje (okno zůstane prázdné,
vyzkoušeno 12/2026). Na hlavní stránce se zápasy, které už proběhly, v „Nejbližších zápasech“
samy označí jako proběhlé.

### „Poslat všechno“ (od 12/2026)
Po kliknutí na záložku „⇪ Poslat na web TTC“ se v okně objeví tlačítko **„Poslat i všechny ostatní
potřebné stránky (N)“**. Okno pak postupně (jedna stránka za 3 s, jako když člověk kliká) nechá
kartu STIS načíst všechny stránky ze seznamu k nahrání a uloží je. Kartu STIS nechte otevřenou;
jde to kdykoliv zastavit. Funguje jen s novou verzí tlačítka — starou záložku smažte a tlačítko
z návodu na stránce Data ze STIS přetáhněte do záložek znovu.

## 13. Okamžité zpracování po nahrání ze STIS

Po kliknutí na „Poslat na web TTC“ databáze Supabase sama řekne GitHubu, ať nahranou
stránku hned zpracuje → na webu je **za 2–3 minuty**. (Samotný hodinový běh GitHub často
vynechává — v prosinci 2026 proběhl jen asi jednou denně.) Hodinový běh zůstává jako záloha.

Potřebuje to jednou nastavit **přístupový klíč GitHubu** uložený v trezoru Supabase:

**A) Klíč na GitHubu**
1. github.com → vpravo nahoře vaše ikona → **Settings** → vlevo úplně dole **Developer settings**
   → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. *Token name:* `Supabase – aktualizace webu`; *Expiration:* nejdelší možná (poznamenejte si datum).
3. *Repository access:* **Only select repositories** → `TTC_Bystrice`.
4. *Permissions* → **Repository permissions** → **Actions** → **Read and write**. Nic dalšího.
   (Klíč umí jen spustit zpracování dat, obsah webu měnit nemůže.)
5. **Generate token** → zkopírovat klíč (`github_pat_…`). Nikomu ho neposílejte.

**B) Supabase**
1. SQL Editor → New query → vložit celý soubor `supabase/migrace-04-okamzite-zpracovani.sql` → **Run**.
2. Nová query, vložit (místo `VLOŽTE_KLÍČ` váš klíč, apostrofy nechat) → **Run**:
   ```sql
   select vault.create_secret('VLOŽTE_KLÍČ', 'github_token');
   ```
3. Tuto query pak smažte (ať klíč nezůstane v uložených dotazech).

**Vyzkoušení:** nahrajte libovolnou stránku ze STIS a do minuty se v GitHubu → Actions →
„Aktualizace dat ze STIS“ objeví nový běh.

**Výměna klíče** (po vypršení — GitHub předem pošle e-mail): vytvořit nový podle A) a v SQL Editoru spustit
```sql
select vault.update_secret((select id from vault.secrets where name = 'github_token'), 'NOVÝ_KLÍČ');
```
Když klíč vyprší nebo chybí, nic se nerozbije — data se jen zpracují až hodinovým během.

## 14. Členská sekce „Pro členy“ (dnes Interní, interni.html)

Členové tu odpovídají na zápasy a tréninky, kapitáni skládají sestavy a překládají zápasy,
všichni hlasují v anketách. Kdo je na soupisce týmu na STIS, odpovídá na jeho zápasy.

**Jednorázové nastavení (správce webu):**
1. Supabase → SQL Editor → New query → vložit celý `supabase/migrace-05-clenska-sekce.sql` → Run.
2. Supabase → Authentication → Sign In / Providers (příp. „Settings“) → **Allow new users to sign up: zapnout**,
   u **Email** vypnout **Confirm email**. (Bez toho se členové nezaregistrují. Nový účet stejně nic nevidí,
   dokud ho neschválíte.)
3. Přihlásit se na `clenove.html` svým účtem do administrace → vybrat své jméno ze soupisky.
4. Záložka **Členové** → Rozvrh tréninků (dny a čas) → Uložit.
5. Tamtéž zkopírovat **Registrační odkaz** a poslat ho členům (WhatsApp).

**Když se někdo zaregistruje:** v záložce Členové → „Čekají na schválení“ → zkontrolovat jméno → **Schválit**.
Pak mu případně změnit roli (správce klubu) nebo ho vybrat jako kapitána týmu.

**Role:** člen (své týmy, tréninky, ankety) · kapitán (navíc sestava, přeložení a ankety svého týmu) ·
správce klubu (všechny týmy, tréninky, ankety, členové) · admin (totéž + jako jediný mění roli admin).

**Zapomenuté heslo:** na přihlašovací stránce „Zapomenuté heslo“ (přijde e-mail; Supabase jich bez vlastního
e-mailového serveru pošle jen pár za hodinu).

**Nový registrační odkaz** (když se starý dostal ven): Členové → „Nový odkaz“. Kdo už je zaregistrovaný, tomu se nic nestane.

**Soupisky** se do databáze kopírují ze STIS: když se změní, ukáže se v záložce Členové tlačítko „Aktualizovat soupisky“.

## 15. Interní a Správa (od 12/2026)

- **Interní** (`interni.html`, v patičce webu odkaz „Interní“): zápasy, tréninky, ankety pro členy.
- **Správa** (`sprava.html`, tlačítko „Správa“ vpravo nahoře v Interní): aktuality, fotogalerie, Data ze STIS,
  Členové (schvalování, role, kapitáni, rozvrh tréninků, registrační odkaz).
- **+ Nový příspěvek** (vpravo nahoře): vybrat Aktualita nebo Fotky do galerie.
- Přihlášení je jedno pro všechno a na zařízení zůstane (odhlásit: vpravo nahoře).
- **Přihlášení** se po zavření prohlížeče samo odhlásí (platí jen v kartě, kde se člověk přihlásil).
  Pod heslem je „Zapomenuté heslo?“: vyplnit e-mail, kliknout, v e-mailu otevřít odkaz a nastavit nové heslo.
- **Profil** (vpravo nahoře, na mobilu 👤): profilová fotka, odkaz na vlastní statistiky, změna e-mailu a hesla.
  Jméno ze soupisky si člověk vybírá jen jednou (při registraci); opravu udělá správce v Supabase
  (Table Editor → clenove → hrac_id a jmeno). Profilovky potřebují migraci 07.
- Tlačítko „Správa“ se teď jmenuje **Správa webu**.

**Role** (Správa → Členové, zaškrtávátka; člověk jich může mít víc; změny rolí a kapitánů se uloží až tlačítkem **Uložit změny** v liště dole):
- *Editor* — aktuality a fotogalerie.
- *Správce klubu* — celý klub v Interní, členové, a také aktuality a fotogalerie.
- *Admin* — všechno včetně Dat ze STIS; jen admin může roli admin dát nebo odebrat.
- Bez role = člen. Kapitán se nastavuje u týmu (Kapitáni týmů).
- **Do Interní** smí celé jen hráči klubu (při registraci vybrali své jméno ze soupisky) a správci/admini.
  **Člen mimo soupisky** (registruje se jako „Nejsem v seznamu“, bez role) vidí v Interní jen **Tréninky**
  a **Ankety pro celý klub** — může odpovídat i hlasovat (potřebuje migraci 11).
  **Editor mimo klub** (registruje se jako „Nejsem v seznamu“, pak mu zaškrtnete Editor) chodí jen do
  Správy webu: přidává aktuality a fotky, Interní nevidí (potřebuje migraci 09).

**Tréninky** (Interní → Tréninky, smí správce a admin): kalendář po měsících (žlutě tréninky, šedě zrušené).
„+ Nový trénink“ nebo klepnutí na volný den: datum, od–do, opakování (neopakuje se / týdně / každé 2 týdny /
vybrané dny) až do zvoleného data, místo, poznámka. Klepnutím na trénink: upravit, zrušit, smazat jeden,
nebo smazat zbytek série (pauza). Potřebuje migraci 08.

**Informace** (Správa webu → Informace, smí správce a admin): texty sekce „Přijďte si zahrát“ na hlavní
stránce — karta Herna (nadpis, řádky název/hodnota, adresa pro mapu) a karta náboru (nadpis, text, kontakt,
telefon, e-mail). Potřebuje migraci 10.

**Jednorázově:** v Supabase spustit `supabase/migrace-06-role-a-fotky.sql` (SQL Editor → Run).
Bez ní nejde uložit aktualitu s více fotkami.

**Více fotek u aktuality:** při přidání vyberte víc fotek najednou. První je titulní; při úpravě jde fotku
odebrat (✕) nebo udělat titulní (★). Na webu má karta „📷 počet“ a po kliknutí jde fotkami listovat
(šipky, klávesnice, přejetí prstem).

---

*Tento soubor si klidně upravujte a doplňujte — je jen pro vaši (a moji budoucí)
orientaci ve webu, žádná část webu se podle něj automaticky negeneruje.*
