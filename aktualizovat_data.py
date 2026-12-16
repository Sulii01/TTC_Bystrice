#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Aktualizace dat webu TTC Bystřice ze STIS (stis.ping-pong.cz)
==============================================================

Co dělá:
  Stáhne z STIS aktuální tabulku, rozpis/výsledky utkání a soupisku pro
  všechna 4 družstva (A/B/C/D) a doplní je do tym-a.html .. tym-d.html.
  Na hlavní stránce (index.html) doplní pro KAŽDÝ tým zvlášť: "Výsledky
  posledních zápasů" (poslední odehraný zápas), "Nejbližší zápasy" (nejbližší
  budoucí utkání) a "Tabulky soutěží" (průběžná tabulka dané soutěže).

  Pokud STIS pro danou soutěž ještě nemá zveřejněná žádná data (typicky před
  začátkem sezóny), příslušná stránka se PONECHÁ BEZE ZMĚNY (zůstane pěkné
  "zatím není k dispozici" hlášení) — nic se nerozbije.

Jak spustit:
  python aktualizovat_data.py

  (Potřebuje jen běžný Python 3, žádné další knihovny se neinstalují.)

Jak upravit na příští sezónu:
  Až STIS otevře nový ročník, změňte ROCNIK a ID soutěží/družstev v sekci
  TEAMS níže (ID najdete v adrese, když si na stis.ping-pong.cz otevřete
  stránku vašeho družstva, např. .../soutez-6722/... a .../druzstvo-66623).

Jak to funguje uvnitř:
  Skript v HTML souborech hledá dvojice značek jako
    <!-- DATA:TABULKA:START -->  ...  <!-- DATA:TABULKA:END -->
  a nahrazuje POUZE obsah mezi nimi. Zbytek stránky (vzhled, texty, odkazy)
  zůstává tak, jak je — skript se ho vůbec nedotkne.
"""

import re
import base64
import gzip
import json
import os
import sys
from datetime import datetime, timezone
from urllib.request import Request, build_opener
from html import unescape as html_unescape

import stis_hraci
import stis_zapisy

BASE = "https://stis.ping-pong.cz"
SVAZ = "420802"
ROCNIK = "2026"            # soutěžní ročník — při nové sezóně změňte
NAS_ODDIL = "420802047"    # ID oddílu TTC Bystřice na STIS

TEAMS = [
    {"letter": "A", "nazev": "TTC Bystřice",   "soutez": "6722", "druzstvo": "66623", "file": "tym-a.html"},
    {"letter": "B", "nazev": "TTC Bystřice B", "soutez": "6723", "druzstvo": "66625", "file": "tym-b.html"},
    {"letter": "C", "nazev": "TTC Bystřice C", "soutez": "6726", "druzstvo": "66628", "file": "tym-c.html"},
    {"letter": "D", "nazev": "TTC Bystřice D", "soutez": "6727", "druzstvo": "66629", "file": "tym-d.html"},
]

# Odkud se berou stránky STIS: tabulka "stis_stranky" v Supabase (nahrává je admin/editor
# tlačítkem „Poslat na web TTC“ ze svého prohlížeče — STIS od 11/2026 nedovoluje
# automatické stahování). Klíč je veřejný (stejný jako ve webu, js/supabase-config.js).
SUPABASE_URL = os.environ.get("TTC_SUPABASE_URL", "https://fptbjlorsntkhvxwipbk.supabase.co")
SUPABASE_KEY = os.environ.get("TTC_SUPABASE_KEY", "sb_publishable_CSbr0yhY2wwplXYcohfMfQ_URL_W_e0")
STARI_DNI = 10            # po kolika dnech bez nahrání se pošle upozornění (týdenní kontrola)

ROOT = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------------------
# Stránky STIS nahrané do Supabase (tlačítkem „Poslat na web TTC“)
# ---------------------------------------------------------------------------

NAHRANE = {}      # klíč stránky -> {"obsah": ..., "ulozeno": datetime, "cesta": ...}
CHYBI = []        # klíče stránek, které skript potřeboval, ale nikdo je zatím nenahrál


def klic_stranky(path):
    """Adresa stránky STIS -> krátký klíč, pod kterým je uložená v Supabase.
    Musí odpovídat funkci klicStranky() v js/stis-import.js."""
    path = path.split("?")[0]
    rules = [
        (r"^/tabulka/.*/soutez-(\d+)", "tabulka/{0}"),
        (r"^/los-vse/.*/soutez-(\d+)/druzstvo-(\d+)", "los/{0}/{1}"),
        (r"^/soupisky/.*/soutez-(\d+)", "soupiska/{0}"),
        (r"^/hrac-(\d+)", "hrac/{0}"),
        (r"^/zapis/.*/utkani-(\d+)", "zapis/{0}"),
        (r"^/oddil-(\d+)", "oddil/{0}"),
        (r"^/adresar/.*/soutez-(\d+)", "adresar/{0}"),
    ]
    for rx, fmt in rules:
        m = re.search(rx, path)
        if m:
            return fmt.format(*m.groups())
    return None


def nacti_nahrane_stranky():
    url = f"{SUPABASE_URL}/rest/v1/stis_stranky?select=klic,cesta,obsah,ulozeno"
    req = Request(url, headers={"apikey": SUPABASE_KEY, "User-Agent": "TTC-Bystrice-aktualizace"})
    try:
        with build_opener().open(req, timeout=60) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
    except Exception as e:   # tabulka ještě neexistuje / Supabase nedostupný — web nechat beze změny
        print(f"::warning title=Nahrané stránky ze STIS nejsou dostupné::{e}")
        rows = []
    for r in rows:
        r["ulozeno"] = datetime.fromisoformat(r["ulozeno"].replace("Z", "+00:00"))
        NAHRANE[r["klic"]] = r
    print(f"Nahraných stránek ze STIS v databázi: {len(rows)}")


def make_opener():
    return None   # kvůli kompatibilitě volání fetch(opener, path); nic se nestahuje


def fetch(opener, path):
    """Vrátí HTML stránky STIS z nahraných stránek. Když stránka nahraná není, vrátí ""
    (parsery pak vrátí prázdný výsledek a web zůstane beze změny)."""
    k = klic_stranky(path)
    row = NAHRANE.get(k)
    if not row:
        CHYBI.append(k)
        return ""
    return decode_mixed(gzip.decompress(base64.b64decode(row["obsah"])))


def decode_mixed(raw):
    """STIS bohužel míchá kódování: statické části stránky posílá jako
    Windows-1250, ale data z databáze (jména, výsledky) jako UTF-8 ve stejné
    odpovědi. Tahle funkce prochází bajty a tam, kde najde platnou UTF-8
    sekvenci, ji použije, jinak dekóduje po jednom bajtu jako Windows-1250."""
    out = []
    i, n = 0, len(raw)
    while i < n:
        b = raw[i]
        if b < 0x80:
            out.append(chr(b))
            i += 1
            continue
        matched = False
        for length in (4, 3, 2):
            if i + length <= n:
                try:
                    out.append(raw[i:i + length].decode("utf-8"))
                except UnicodeDecodeError:
                    continue
                i += length
                matched = True
                break
        if not matched:
            out.append(bytes([b]).decode("cp1250", errors="replace"))
            i += 1
    return "".join(out)


# ---------------------------------------------------------------------------
# Parsování tabulky soutěže (embedovaná JSON data ve stránce /tabulka/...)
# ---------------------------------------------------------------------------

def parse_tabulka(html, nas_oddil):
    m = re.search(r'var initTabData\s*=\s*"(.*?)";', html, re.S)
    if not m:
        return None
    try:
        # STIS posílá data jako JSON text, ještě jednou zabalený jako JSON řetězec
        # (tzn. dvojitě zakódované) — proto se dekóduje json.loads dvakrát za sebou.
        inner_json_text = json.loads('"' + m.group(1) + '"')
        data = json.loads(inner_json_text)
    except json.JSONDecodeError:
        return None
    tables = data.get("tables") or []
    if not tables or not tables[0].get("data"):
        return None
    rows = []
    for i, r in enumerate(tables[0]["data"], start=1):
        rows.append({
            "poradi": i,
            "nazev": r.get("nazev", ""),
            "je_nas": str(r.get("id_oddil")) == nas_oddil,
            "zapasy": r.get("pocet", 0),
            "v": r.get("vyhry", 0),
            "r": r.get("remizy", 0),
            "p": r.get("prohry", 0),
            "skore": f'{r.get("vyhrbody", 0)}:{r.get("prohrbody", 0)}',
            "body": r.get("body", 0),
        })
    return rows


# ---------------------------------------------------------------------------
# Parsování rozpisu a výsledků utkání (/los-vse/...)
# ---------------------------------------------------------------------------

TD_RE = re.compile(r'<td[^>]*class="([^"]*)"[^>]*>|<td[^>]*>', re.S)


def _cell_text(cell_html):
    # vezme čitelný text buňky (řeší i <a>Text</a> uvnitř)
    text = re.sub(r"<[^>]+>", " ", cell_html)
    text = html_unescape(text)
    return re.sub(r"\s+", " ", text).strip()


SCORE_RE = re.compile(r"^\d+\s*:\s*\d+$")


def _extract_vysledek(cell_html):
    # Buňka s výsledkem obsahuje atribut poznamka="<b>Výsledek:</b> 7:11 ... Body hostů: ..."
    # s detailem zápasu, který má uvnitř svoje vlastní "<" a ">". Obecné odstranění tagů
    # by celý detail vysypalo do viditelného textu (a na web by se dostal dlouhý nesmysl).
    # Viditelné skóre je vždy až ÚPLNĚ NA KONCI buňky (např. ...">7:11</a>), proto se bere
    # poslední kus textu mezi ">" a "<". STIS u některých utkání mění třídu odkazu
    # (např. neověřený výsledek), takže se na class="vysledek" nespoléháme.
    segments = [html_unescape(t).strip() for t in re.findall(r">([^<>]*)(?=<|$)", ">" + cell_html)]
    segments = [t for t in segments if t]
    if segments and SCORE_RE.match(segments[-1]):
        return re.sub(r"\s+", "", segments[-1])
    # záchrana: krátký viditelný text (např. "kont.") nebo poslední skóre v textu buňky
    text = _cell_text(cell_html)
    if len(text) <= 12:
        return text
    scores = re.findall(r"\d+\s*:\s*\d+", segments[-1] if segments else text)
    return re.sub(r"\s+", "", scores[-1]) if scores else ""


def _extract_odkaz(cell_html, row_html):
    # Odkaz na detail konkrétního utkání: primárně odkaz na skóre v buňce s výsledkem,
    # jinak jakýkoliv odkaz v řádku, který vede na utkání (ne na družstvo/oddíl).
    def usable(href):
        href = html_unescape(href).strip()
        if not href or href.startswith(("#", "javascript", "mailto")):
            return None
        return href if href.startswith("http") else BASE + "/" + href.lstrip("/")
    for href in re.findall(r'href="([^"]*)"', cell_html):
        url = usable(href)
        if url:
            return url
    for href in re.findall(r'href="([^"]*)"', row_html):
        if re.search(r"utkani|zapis", href, re.I):
            url = usable(href)
            if url:
                return url
    return ""


def parse_los(html):
    if "Žádná utkání!" in html:
        return []
    tbody_m = re.search(r'<table class="table los.*?<tbody>(.*?)</tbody>', html, re.S)
    if not tbody_m:
        return []
    rows_html = re.findall(r"<tr>(.*?)</tr>", tbody_m.group(1), re.S)
    matches = []
    for row_html in rows_html:
        cells = re.findall(r"<td\b[^>]*>(.*?)</td>", row_html, re.S)
        if len(cells) < 4:
            continue
        kolo = _cell_text(cells[0]).rstrip(".").strip()
        datum = _cell_text(cells[1])
        domaci = _cell_text(cells[2])
        hoste = _cell_text(cells[3])
        vysledek = _extract_vysledek(cells[4]) if len(cells) > 4 else ""
        odkaz = _extract_odkaz(cells[4], row_html) if len(cells) > 4 and vysledek else ""
        if not (kolo or datum or domaci or hoste):
            continue
        matches.append({
            "kolo": kolo, "datum": datum, "domaci": domaci,
            "hoste": hoste, "vysledek": vysledek, "odkaz": odkaz,
        })
    return matches


# ---------------------------------------------------------------------------
# Parsování soupisky družstva (/soupisky/...)
# ---------------------------------------------------------------------------

def parse_soupiska(html, id_druzstvo):
    # oddílové soupisky jsou jedna společná tabulka pro celou soutěž,
    # rozdělená hlavičkovými řádky <tr><th ... value="ID">Název</th></tr>
    pattern = re.compile(
        r'<tr>\s*<th colspan="7" class="head-dru" value="(\d+)">.*?</th>\s*</tr>(.*?)(?=<tr>\s*<th colspan="7"|$)',
        re.S,
    )
    for team_id, block in pattern.findall(html):
        if team_id != str(id_druzstvo):
            continue
        players = []
        for row_html in re.findall(r"<tr[^>]*class=\"[^\"]*c-dru[^\"]*\">(.*?)</tr>", block, re.S):
            cells = re.split(r"<td>", row_html)
            cells = [c for c in cells if c.strip()]
            texts = [_cell_text(c) for c in cells]
            texts = [t for t in texts if t != ""]
            if len(texts) < 4:
                continue
            odkaz = re.search(r'<a href="(/hrac-(\d+)/[^"]*)"', row_html)
            poradi, jmeno, rocnik_nar, umisteni = texts[0], texts[1], texts[2], texts[3]
            str_rating = texts[4] if len(texts) > 4 else ""
            players.append({
                "poradi": poradi.rstrip("."),
                "jmeno": jmeno,
                "zebricek": f"{umisteni} (STR {str_rating})" if str_rating else umisteni,
                "id": odkaz.group(2) if odkaz else None,
                "stis_cesta": odkaz.group(1) if odkaz else None,
            })
        return players
    return None


# ---------------------------------------------------------------------------
# Generování HTML fragmentů
# ---------------------------------------------------------------------------

def render_tabulka(rows):
    body = ['<div class="table-wrap">', '  <table class="tabulka">', "    <thead>",
            "      <tr><th>#</th><th>Družstvo</th><th>Zápasy</th><th>V</th><th>R</th>"
            "<th>P</th><th>Skóre</th><th>Body</th></tr>", "    </thead>", "    <tbody>"]
    for r in rows:
        cls = ' class="tabulka--nas"' if r["je_nas"] else ""
        body.append(
            f'      <tr{cls}><td>{r["poradi"]}</td><td>{r["nazev"]}</td><td>{r["zapasy"]}</td>'
            f'<td>{r["v"]}</td><td>{r["r"]}</td><td>{r["p"]}</td><td>{r["skore"]}</td><td>{r["body"]}</td></tr>'
        )
    body += ["    </tbody>", "  </table>", "</div>"]
    return "\n    ".join(body)


NAS_NAZEV = "Bystřice"   # podle tohoto slova se v rozpisu pozná naše družstvo


def _vysledek_nas(m):
    # Výsledek z pohledu Bystřice: "win" / "loss" / "draw", případně None (neodehráno, nečitelné).
    sc = re.match(r"^(\d+):(\d+)$", m.get("vysledek") or "")
    if not sc:
        return None
    d, h = int(sc.group(1)), int(sc.group(2))
    if NAS_NAZEV in m["domaci"]:
        nase, souper = d, h
    elif NAS_NAZEV in m["hoste"]:
        nase, souper = h, d
    else:
        return None
    return "win" if nase > souper else "loss" if nase < souper else "draw"


def render_rozpis(matches):
    body = ['<div class="table-wrap">', '  <table class="tabulka rozpis">', "    <thead>",
            "      <tr><th>Kolo</th><th>Datum</th><th>Domácí</th><th>Hosté</th><th>Výsledek</th></tr>",
            "    </thead>", "    <tbody>"]
    stitky = {"win": "Výhra", "loss": "Prohra", "draw": "Remíza"}
    for m in matches:
        def tym(nazev):
            return f'<strong class="rozpis__nas">{nazev}</strong>' if NAS_NAZEV in nazev else nazev
        stav = _vysledek_nas(m)
        if not m["vysledek"]:
            vysl = '<span class="rozpis__ceka">—</span>'
        else:
            skore = (f'<a href="zapas.html?id={zapis_id(m["odkaz"])}" title="Zápis o utkání">'
                     f'{m["vysledek"]}</a>') if zapis_id(m.get("odkaz")) else m["vysledek"]
            vysl = f'<span class="rozpis__skore">{skore}</span>'
            if stav:
                vysl += f' <span class="rozpis__stav rozpis__stav--{stav}">{stitky[stav]}</span>'
        cls = f' class="rozpis--{stav}"' if stav else ""
        body.append(
            f'      <tr{cls}><td>{m["kolo"]}</td><td>{m["datum"]}</td><td>{tym(m["domaci"])}</td>'
            f'<td>{tym(m["hoste"])}</td><td>{vysl}</td></tr>'
        )
    body += ["    </tbody>", "  </table>", "</div>"]
    return "\n    ".join(body)


def _odkaz_hrace(p):
    # jméno hráče vede na jeho detail (hrac.html), pokud o něm máme data ze STIS
    if p.get("id"):
        return f'<a href="hrac.html?id={p["id"]}" class="soupiska__hrac">{p["jmeno"]}</a>'
    return p["jmeno"]


def render_soupiska(players):
    if not players:
        return (
            '<p style="margin:0">Družstvo zatím <strong style="color:var(--yellow)">nemá schválenou soupisku</strong> '
            "pro tuto sezónu.</p>"
            '<div class="table-wrap" style="margin-top:18px"><table class="roster-table">'
            "<thead><tr><th>#</th><th>Jméno hráče</th><th>Žebříček</th></tr></thead>"
            '<tbody><tr><td colspan="3" style="text-align:center;color:var(--grey)">'
            "Soupiska zatím nebyla schválena</td></tr></tbody></table></div>"
        )
    rows = "".join(
        f'<tr><td>{p["poradi"]}</td><td>{_odkaz_hrace(p)}</td><td>{p["zebricek"]}</td></tr>'
        for p in players
    )
    return (
        '<p style="margin:0">Aktuální soupiska družstva pro tuto sezónu:</p>'
        f'<div class="table-wrap" style="margin-top:18px"><table class="roster-table">'
        "<thead><tr><th>#</th><th>Jméno hráče</th><th>Žebříček</th></tr></thead>"
        f"<tbody>{rows}</tbody></table></div>"
    )


def zapis_id(odkaz):
    # ".../zapis/.../utkani-672666" -> "672666"
    m = re.search(r"utkani-(\d+)", odkaz or "")
    return m.group(1) if m else None


def render_zapas_tlacitko(odkaz):
    return (f'<a href="zapas.html?id={zapis_id(odkaz)}" class="btn btn--sm btn--ghost">'
            "Detail zápasu →</a>")


def render_stis_tlacitko(url):
    return (f'<a href="{url}" target="_blank" rel="noopener" class="btn btn--sm btn--ghost">'
            "Výsledky na STIS ↗</a>")


def render_vysledek_karta(last_match, team):
    # Tlačítko vede na detail posledního utkání; když ho STIS nemá, na výsledky družstva.
    team_url = f"{BASE}/vysledky/svaz-{SVAZ}/rocnik-{ROCNIK}/soutez-{team['soutez']}/druzstvo-{team['druzstvo']}"
    if not last_match or not last_match.get("vysledek"):
        return ('<div class="result-card__empty">Zatím žádný odehraný zápas v této sezóně.</div>'
                + render_stis_tlacitko(team_url))
    # Výherní stranu zvýrazníme (skóre je ve tvaru DOMÁCÍ:HOSTÉ); u remízy nezvýrazňujeme nic.
    cls_d = cls_h = "is-draw"
    score = last_match["vysledek"]
    m = re.match(r"\s*(\d+)\s*:\s*(\d+)\s*$", score)
    if m:
        d, h = int(m.group(1)), int(m.group(2))
        if d != h:
            cls_d, cls_h = ("is-winner", "is-loser") if d > h else ("is-loser", "is-winner")
        score = (f'<span class="{cls_d}">{d}</span><span class="result-card__colon">:</span>'
                 f'<span class="{cls_h}">{h}</span>')
    return (
        f'<div class="result-card__score">{score}</div>'
        # Každý tým je nezalomitelný celek; řádek se smí zalomit jen mezi týmy (pomlčka zůstává u domácích).
        '<div class="result-card__teams">'
        f'<span class="result-card__side"><span class="{cls_d}">{last_match["domaci"]}</span>'
        '<span class="result-card__dash"> –</span></span> '
        f'<span class="result-card__side"><span class="{cls_h}">{last_match["hoste"]}</span></span></div>'
        f'<div class="result-card__meta">{last_match["datum"]}</div>'
        + (render_zapas_tlacitko(last_match["odkaz"]) if zapis_id(last_match.get("odkaz"))
           else render_stis_tlacitko(team_url))
    )


def render_nejblizsi(next_match):
    if not next_match:
        return '<div class="match-card__empty">Momentálně není naplánován žádný nadcházející zápas.</div>'
    return (
        '<div class="match-card__teams">'
        f'<span class="match-card__team">{next_match["domaci"]}</span>'
        '<span class="match-card__vs">VS</span>'
        f'<span class="match-card__team">{next_match["hoste"]}</span>'
        "</div>"
        f'<div class="match-card__meta">Kolo {next_match["kolo"]} · {next_match["datum"]}</div>'
    )


# ---------------------------------------------------------------------------
# Náhrada obsahu mezi značkami v HTML souborech
# ---------------------------------------------------------------------------

def replace_marker(html, marker, new_inner):
    pattern = re.compile(
        r"(<!--\s*DATA:" + re.escape(marker) + r":START\s*-->)(.*?)(<!--\s*DATA:" + re.escape(marker) + r":END\s*-->)",
        re.S,
    )
    if not pattern.search(html):
        print(f"  [!] značka DATA:{marker} nenalezena, přeskočeno")
        return html, False
    return pattern.sub(lambda m: m.group(1) + "\n      " + new_inner + "\n      " + m.group(3), html), True


def load(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def save(path, content):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)


# ---------------------------------------------------------------------------
# Hlavní běh
# ---------------------------------------------------------------------------

def aktualizuj_hrace(opener, hraci):
    """Stáhne ze STIS stránku každého hráče z našich soupisek a uloží ji jako JSON
    do data/hraci/ID.json. Při chybě u jednoho hráče se ponechá jeho starý soubor."""
    if not hraci:
        return
    out_dir = os.path.join(ROOT, "data", "hraci")
    os.makedirs(out_dir, exist_ok=True)
    print(f"\nHráči: {len(hraci)} (detaily ze STIS)")
    zmeneno = 0
    for pid, info in sorted(hraci.items()):
        html = fetch(opener, info["stis_cesta"])
        if not html:
            continue          # stránka hráče zatím nebyla nahrána — nechat stará data
        try:
            data = stis_hraci.parse_hrac(html)
        except Exception as e:
            print(f"  [!] hráč {pid}: {e}")
            continue
        if not data or not data.get("jmeno"):
            print(f"  [!] hráč {pid}: stránku se nepodařilo přečíst, ponechávám beze změny")
            continue
        data["id"] = pid
        data["tymy"] = info["tymy"]
        data["stis_url"] = BASE + info["stis_cesta"]
        text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        path = os.path.join(out_dir, f"{pid}.json")
        old = load(path) if os.path.exists(path) else None
        if old != text:
            save(path, text)
            zmeneno += 1
    print(f"  -> aktualizováno hráčů: {zmeneno}")
    uloz_seznam_hracu(hraci)


def uloz_seznam_hracu(hraci=None):
    """data/hraci/index.json — přehled všech hráčů pro stránku hraci.html."""
    out_dir = os.path.join(ROOT, "data", "hraci")
    seznam = []
    for f in sorted(os.listdir(out_dir)):
        if not f.endswith(".json") or f == "index.json":
            continue
        try:
            d = json.loads(load(os.path.join(out_dir, f)))
        except ValueError:
            continue
        akt = (d.get("sezony") or [{}])[0]
        seznam.append({"id": d["id"], "jmeno": d.get("jmeno"), "tymy": d.get("tymy", []),
                       "str": (d.get("str") or {}).get("str"), "rok_narozeni": d.get("rok_narozeni"),
                       "dvouhry": akt.get("dvouhry")})
    # hráči oddílu, jejichž stránku zatím nikdo nenahrál: aspoň jméno ze stránky oddílu
    # (kvůli registraci do členské sekce a přehledu Hráči klubu)
    znami = {h["id"] for h in seznam}
    for pid, info in (hraci or {}).items():
        if pid not in znami and info.get("jmeno"):
            seznam.append({"id": pid, "jmeno": info["jmeno"], "tymy": info.get("tymy", []), "str": None,
                           "rok_narozeni": None, "dvouhry": None, "bez_detailu": True})
    seznam.sort(key=lambda h: (-(h["str"] or 0), h["jmeno"] or ""))
    text = json.dumps(seznam, ensure_ascii=False, separators=(",", ":"))
    path = os.path.join(out_dir, "index.json")
    if (load(path) if os.path.exists(path) else None) != text:
        save(path, text)


def aktualizuj_zapisy(opener, zapisy):
    """Zpracuje nahraný zápis každého odehraného utkání našich družstev do data/zapisy/ID.json.
    Utkání, jejichž zápis zatím nikdo nenahrál, se přeskočí (stránka zápasu pak ukáže,
    že zápis zatím není k dispozici)."""
    out_dir = os.path.join(ROOT, "data", "zapisy")
    os.makedirs(out_dir, exist_ok=True)
    print(f"\nZápisy o utkání: {len(zapisy)} odehraných")
    zpracovano = zmeneno = 0
    for zid, info in sorted(zapisy.items()):
        path = os.path.join(out_dir, f"{zid}.json")
        html = fetch(opener, info["stis_cesta"])
        if not html:
            continue          # zápis zatím nebyl nahrán
        try:
            data = stis_zapisy.parse_zapis(html)
        except Exception as e:
            print(f"  [!] zápis {zid}: {e}")
            continue
        zpracovano += 1
        if not data or not data.get("hry"):
            print(f"  [!] zápis {zid}: nepodařilo se přečíst, ponechávám beze změny")
            continue
        data["id"] = zid
        # družstvo, když ho neznáme z rozpisu: podle názvu domácích/hostů v zápisu
        data["tym"] = info["tym"] or next((t["letter"] for t in TEAMS
                                           if t["nazev"] in (data["domaci"]["nazev"], data["hoste"]["nazev"])), None)
        text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        if (load(path) if os.path.exists(path) else None) != text:
            save(path, text)
            zmeneno += 1
    # seznam dostupných zápisů (stránka hráče podle něj pozná, které zápasy mají detail)
    ids = sorted(f[:-5] for f in os.listdir(out_dir) if f.endswith(".json") and f != "index.json")
    index = json.dumps(ids, separators=(",", ":"))
    ip = os.path.join(out_dir, "index.json")
    if (load(ip) if os.path.exists(ip) else None) != index:
        save(ip, index)
    print(f"  -> zpracováno {zpracovano}, změněno {zmeneno}, celkem k dispozici {len(ids)}")


def uloz_potrebne_stranky(hraci, zapisy):
    """Seznam stránek STIS, které web potřebuje, pro přehled „Data ze STIS“ v administraci
    (data/stis-potreba.json). Stav (kdy byla stránka naposledy nahraná) si přehled
    načte sám ze Supabase."""
    polozky = []
    for t in TEAMS:
        sv, r, so, dr, l = SVAZ, ROCNIK, t["soutez"], t["druzstvo"], t["letter"]
        polozky += [
            {"klic": f"los/{so}/{dr}", "skupina": "povinne", "popis": f"Tým {l} — rozpis a výsledky",
             "url": f"{BASE}/los-vse/svaz-{sv}/rocnik-{r}/soutez-{so}/druzstvo-{dr}"},
            {"klic": f"tabulka/{so}", "skupina": "povinne", "popis": f"Tým {l} — tabulka soutěže",
             "url": f"{BASE}/tabulka/svaz-{sv}/rocnik-{r}/soutez-{so}"},
            {"klic": f"soupiska/{so}", "skupina": "obcas", "popis": f"Tým {l} — soupiska",
             "url": f"{BASE}/soupisky/svaz-{sv}/rocnik-{r}/soutez-{so}"},
            {"klic": f"adresar/{so}", "skupina": "obcas", "popis": f"Tým {l} — adresář soutěže (kontakty, herny)",
             "url": f"{BASE}/adresar/svaz-{sv}/rocnik-{r}/soutez-{so}"},
        ]
    polozky.append({"klic": f"oddil/{NAS_ODDIL}", "skupina": "obcas", "popis": "Oddíl — seznam všech hráčů klubu",
                    "url": f"{BASE}/oddil-{NAS_ODDIL}/svaz-{SVAZ}/rocnik-{ROCNIK}"})
    zap_dir = os.path.join(ROOT, "data", "zapisy")
    for zid, info in sorted(zapisy.items(), key=lambda x: x[0], reverse=True):
        ma_data = os.path.exists(os.path.join(zap_dir, f"{zid}.json"))
        polozky.append({"klic": f"zapis/{zid}", "skupina": "zapisy", "hotovo": ma_data,
                        "popis": f"Tým {info['tym']} — zápis {info['datum']}",
                        "url": BASE + info["stis_cesta"]})
    for pid, info in sorted(hraci.items()):
        jmeno = info.get("jmeno") or pid
        jp = os.path.join(ROOT, "data", "hraci", f"{pid}.json")
        if os.path.exists(jp):
            try:
                jmeno = json.loads(load(jp)).get("jmeno") or pid
            except ValueError:
                pass
        polozky.append({"klic": f"hrac/{pid}", "skupina": "hraci", "popis": jmeno,
                        "url": BASE + info["stis_cesta"]})
    text = json.dumps(polozky, ensure_ascii=False, indent=0)
    path = os.path.join(ROOT, "data", "stis-potreba.json")
    if (load(path) if os.path.exists(path) else None) != text:
        save(path, text)


def zapasy_z_rozpisu(html, tym):
    # Zápasy týmu z rozpisu, který je na stránce týmu (mezi značkami ROZPIS) — pro členskou
    # sekci (clenove.html). Klíč „B-13“ = tým + kolo (nezmění se ani po přeložení zápasu).
    m = re.search(r"<!-- DATA:ROZPIS:START -->(.*?)<!-- DATA:ROZPIS:END -->", html, re.S)
    if not m:
        return []
    zapasy = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", m.group(1), re.S):
        tds = re.findall(r"<td>(.*?)</td>", row, re.S)
        if len(tds) < 5:
            continue
        kolo, datum, domaci, hoste = (_cell_text(t) for t in tds[:4])
        d = re.search(r"(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}:\d{2}))?", datum)
        if not kolo or not d:
            continue
        vysledek = _cell_text(tds[4])
        sc = re.search(r"\d+:\d+", vysledek)
        zid = re.search(r"zapas\.html\?id=(\d+)", tds[4])
        zapasy.append({
            "klic": f"{tym}-{kolo}", "tym": tym, "kolo": kolo,
            "datum": f"{d.group(3)}-{int(d.group(2)):02d}-{int(d.group(1)):02d}", "cas": d.group(4) or "",
            "domaci": domaci, "hoste": hoste, "doma": NAS_NAZEV in domaci,
            "vysledek": sc.group(0) if sc else "", "zapis": zid.group(1) if zid else "",
        })
    return zapasy


NASE_HERNA = "ZŠ Bystřice"


def mista_z_zapisu():
    # Kde jednotlivá družstva hrají doma — podle „místa“ v zápisech jejich domácích utkání
    # (nejčastější zápis vyhrává). Pro naše družstva vždy NASE_HERNA.
    from collections import Counter
    pocty = {}
    zap_dir = os.path.join(ROOT, "data", "zapisy")
    for f in os.listdir(zap_dir) if os.path.isdir(zap_dir) else []:
        if not f[0].isdigit() or not f.endswith(".json"):
            continue
        try:
            d = json.loads(load(os.path.join(zap_dir, f)))
            nazev, misto = d["domaci"]["nazev"], (d.get("misto") or "").strip()
        except (ValueError, KeyError, TypeError):
            continue
        if misto and "\\" not in misto:
            pocty.setdefault(nazev, Counter())[misto] += 1
    return {k: c.most_common(1)[0][0] for k, c in pocty.items()}


def uloz_zapasy(zapasy):
    mista = mista_z_zapisu()
    for z in zapasy:
        z["misto"] = NASE_HERNA if z["doma"] else mista.get(z["domaci"], "")
    text = json.dumps(zapasy, ensure_ascii=False, indent=0)
    path = os.path.join(ROOT, "data", "zapasy.json")
    if (load(path) if os.path.exists(path) else None) != text:
        save(path, text)
        print(f"\nZápasy pro členskou sekci: {len(zapasy)} (data/zapasy.json)")


def main():
    opener = make_opener()
    nacti_nahrane_stranky()

    all_last_matches = {}
    upcoming_by_letter = {}
    all_tables = {}
    zapisy = {}       # ID utkání -> {"stis_cesta": ..., "datum": ..., "tym": "A"} (odehraná utkání)
    hraci = {}        # ID hráče -> {"stis_cesta": ..., "tymy": ["A", ...]} ze všech našich soupisek
    teams_with_los_data = set()
    vsechny_zapasy = []   # pro členskou sekci (data/zapasy.json)

    for team in TEAMS:
        letter, soutez, druzstvo, fname = team["letter"], team["soutez"], team["druzstvo"], team["file"]
        print(f"\nTým {letter} — soutěž {soutez}, družstvo {druzstvo}")
        path = os.path.join(ROOT, fname)
        if not os.path.exists(path):
            print(f"  [!] soubor {fname} nenalezen, přeskočeno")
            continue
        html = load(path)
        changed = False

        # tabulka
        tab_html = fetch(opener, f"/tabulka/svaz-{SVAZ}/rocnik-{ROCNIK}/soutez-{soutez}")
        rows = parse_tabulka(tab_html, NAS_ODDIL)
        if rows:
            all_tables[letter] = rows
            html, ok = replace_marker(html, "TABULKA", render_tabulka(rows))
            changed = changed or ok
            print(f"  tabulka: {len(rows)} družstev (aktualizováno)")
        else:
            print("  tabulka: stránka zatím nebyla nahrána — ponechávám beze změny")

        # rozpis a výsledky
        los_html = fetch(opener, f"/los-vse/svaz-{SVAZ}/rocnik-{ROCNIK}/soutez-{soutez}/druzstvo-{druzstvo}")
        matches = parse_los(los_html)
        if matches:
            teams_with_los_data.add(letter)
            html, ok = replace_marker(html, "ROZPIS", render_rozpis(matches))
            changed = changed or ok
            print(f"  rozpis: {len(matches)} utkání (aktualizováno)")

            played = [m for m in matches if m["vysledek"]]
            for m in played:
                zid = zapis_id(m.get("odkaz"))
                if zid:
                    zapisy[zid] = {"stis_cesta": m["odkaz"].replace(BASE, ""), "datum": m["datum"], "tym": letter}
            if played:
                all_last_matches[letter] = played[-1]
            future = [m for m in matches if not m["vysledek"]]
            if future:
                upcoming_by_letter[letter] = future[0]
        else:
            print("  rozpis: stránka zatím nebyla nahrána (nebo nemá utkání) — ponechávám beze změny")
            # odehraná utkání aspoň z rozpisu, který už na webu je (kvůli zápisům)
            for row in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
                m = re.search(r"zapas\.html\?id=(\d+)", row)
                if m:
                    tds = re.findall(r"<td>(.*?)</td>", row, re.S)
                    zapisy.setdefault(m.group(1), {
                        "stis_cesta": f"/zapis/svaz-{SVAZ}/rocnik-{ROCNIK}/soutez-{soutez}/utkani-{m.group(1)}",
                        "datum": _cell_text(tds[1]) if len(tds) > 1 else "", "tym": letter})

        # soupiska
        soup_html = fetch(opener, f"/soupisky/svaz-{SVAZ}/rocnik-{ROCNIK}/soutez-{soutez}")
        players = parse_soupiska(soup_html, druzstvo)
        if players:
            for pl in players:
                if pl.get("id"):
                    h = hraci.setdefault(pl["id"], {"stis_cesta": pl["stis_cesta"], "tymy": []})
                    h["tymy"].append(letter)
            html, ok = replace_marker(html, "SOUPISKA", render_soupiska(players))
            changed = changed or ok
            print(f"  soupiska: {len(players)} hráčů (aktualizováno)")
        else:
            print("  soupiska: stránka zatím nebyla nahrána (nebo soupiska není schválená) — ponechávám beze změny")

        vsechny_zapasy += zapasy_z_rozpisu(html, letter)

        if changed:
            save(path, html)
            print(f"  -> uloženo do {fname}")

    # hráči, jejichž soupiska teď nahraná není: vzít je z dřívějších dat, ať nezmizí z přehledu
    hraci_dir = os.path.join(ROOT, "data", "hraci")
    if os.path.isdir(hraci_dir):
        for f in os.listdir(hraci_dir):
            if f.endswith(".json") and f != "index.json" and f[:-5] not in hraci:
                try:
                    d = json.loads(load(os.path.join(hraci_dir, f)))
                    hraci[d["id"]] = {"stis_cesta": d["stis_url"].replace(BASE, ""), "tymy": d.get("tymy", [])}
                except (ValueError, KeyError):
                    pass

    # všichni hráči oddílu (i ti, kteří letos nejsou na soupisce žádného našeho družstva)
    oddil_html = fetch(opener, f"/oddil-{NAS_ODDIL}/svaz-{SVAZ}/rocnik-{ROCNIK}")
    if oddil_html:
        pred = len(hraci)
        for cesta, pid, jmeno in re.findall(r'<a[^>]*href="(/hrac-(\d+)/[^"]*)"[^>]*>(.*?)</a>', oddil_html, re.S):
            if pid not in hraci and _cell_text(jmeno):
                hraci[pid] = {"stis_cesta": cesta, "tymy": [], "jmeno": _cell_text(jmeno)}
        print(f"\nOddíl: {len(hraci) - pred} hráčů navíc (letos mimo soupisky našich družstev)")

    # adresáře soutěží (kontakty, herny) — zatím se jen ukládají jako vzor pro budoucí zpracování
    vzor_dir = os.path.join(ROOT, "data", "stis-vzor")
    for team in TEAMS:
        adr = fetch(opener, f"/adresar/svaz-{SVAZ}/rocnik-{ROCNIK}/soutez-{team['soutez']}")
        if adr:
            os.makedirs(vzor_dir, exist_ok=True)
            path = os.path.join(vzor_dir, f"adresar-{team['soutez']}.html")
            if (load(path) if os.path.exists(path) else None) != adr:
                save(path, adr)
                print(f"Adresář soutěže {team['soutez']}: uložen vzor")

    # detaily hráčů (stránka hrac.html čte data/hraci/ID.json)
    aktualizuj_hrace(opener, hraci)
    # zápisy, které někdo nahrál, i když utkání není v žádném známém rozpisu
    for k, r in NAHRANE.items():
        if k.startswith("zapis/") and k[6:] not in zapisy:
            zapisy[k[6:]] = {"stis_cesta": r["cesta"], "datum": "", "tym": None}

    # zápisy o utkání (stránka zapas.html čte data/zapisy/ID.json)
    aktualizuj_zapisy(opener, zapisy)
    # přehled stránek k nahrání (stránka Data ze STIS v administraci)
    uloz_potrebne_stranky(hraci, zapisy)
    uloz_zapasy(vsechny_zapasy)

    # index.html — výsledky posledních zápasů, nejbližší zápasy, tabulky soutěží
    index_path = os.path.join(ROOT, "index.html")
    if os.path.exists(index_path):
        print("\nindex.html")
        html = load(index_path)
        any_change = False
        # kdy byly naposledy nahrané rozpisy (z nich jsou výsledky a nejbližší zápasy)
        casy = [r["ulozeno"] for k, r in NAHRANE.items() if k.startswith("los/")]
        if casy:
            d = max(casy).astimezone()
            html, ok = replace_marker(html, "STAV", f'<span class="data-stav">Data ze STIS ke dni {d.day}. {d.month}. {d.year}</span>')
            any_change = any_change or ok
        for team in TEAMS:
            letter = team["letter"]

            if letter in all_tables:
                html, ok = replace_marker(html, f"TABULKA:{letter}", render_tabulka(all_tables[letter]))
                any_change = any_change or ok

            if letter not in teams_with_los_data:
                # STIS pro tento tým zatím nemá vůbec žádné rozlosování — nechat
                # stránku beze změny, ať tam zůstane hezčí popisný placeholder.
                continue
            last = all_last_matches.get(letter)
            html, ok = replace_marker(html, f"VYSLEDKY:{letter}", render_vysledek_karta(last, team))
            any_change = any_change or ok

            next_match = upcoming_by_letter.get(letter)
            html, ok = replace_marker(html, f"NEJBLIZSI:{letter}", render_nejblizsi(next_match))
            any_change = any_change or ok

        if any_change:
            save(index_path, html)
            print("  -> uloženo do index.html")

    print("\nHotovo.")


def zkontroluj_stari():
    """Týdenní kontrola (proměnná prostředí TTC_KONTROLA_STARI=1): když tabulky a rozpisy
    nikdo nenahrál déle než STARI_DNI dní, skončit CHYBOU — GitHub pošle upozornění e-mailem."""
    if os.environ.get("TTC_KONTROLA_STARI") != "1":
        return
    klice = [f"tabulka/{t['soutez']}" for t in TEAMS] + [f"los/{t['soutez']}/{t['druzstvo']}" for t in TEAMS]
    ted = datetime.now(timezone.utc)
    stare = []
    for k in klice:
        r = NAHRANE.get(k)
        dni = (ted - r["ulozeno"]).days if r else None
        if dni is None or dni > STARI_DNI:
            stare.append(f"{k} ({'nikdy' if dni is None else f'před {dni} dny'})")
    if not stare:
        return
    print(f"\n[!] Tabulky/rozpisy ze STIS jsou starší než {STARI_DNI} dní nebo chybí: " + ", ".join(stare))
    print("    Otevřete stránku Data ze STIS v administraci webu a nahrajte je tlačítkem „Poslat na web TTC“.")
    print("::error title=Data ze STIS jsou stará::Tabulky a rozpisy nikdo nenahrál déle než "
          f"{STARI_DNI} dní ({len(stare)} stránek). Nahrajte je přes administraci webu → Data ze STIS.")
    sys.exit(2)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # pragma: no cover
        print(f"\nChyba: {exc}")
        sys.exit(1)
    zkontroluj_stari()
