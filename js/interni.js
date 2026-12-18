// TTC Bystřice — Interní (interni.html): účty členů, odpovědi na zápasy a tréninky,
// sestavy, přeložení zápasů, ankety, správa členů.
//
// Data: zápasy z data/zapasy.json (z rozpisu na STIS, generuje aktualizovat_data.py),
// hráči z data/hraci/index.json, vše ostatní v Supabase (supabase/migrace-05-clenska-sekce.sql).
// Kdo co smí, hlídá databáze (RLS). Tady se to jen zobrazuje podle stejných pravidel.
//
// Registrace: správce pošle odkaz interni.html?pozvanka=KÓD. Člen si vybere své jméno ze
// soupisky, zadá e-mail a heslo a čeká na schválení správcem nebo adminem.
(function () {
  var cfg = window.TTC_SUPABASE;
  // Na stránce Správa (sprava.html) se vykresluje jen správa členů do #clenove-app.
  var REZIM = document.getElementById('clenove-app') ? 'sprava' : 'interni';
  var $app = document.getElementById(REZIM === 'sprava' ? 'clenove-app' : 'app');
  if (!$app) return;
  if (!window.supabase || !cfg) {
    $app.innerHTML = '<p class="cl-prazdne">Stránku se nepodařilo načíst (chybí připojení k internetu?). Zkuste ji obnovit.</p>';
    return;
  }
  // společné přihlášení s Správou a Daty ze STIS (zůstává na zařízení)
  var sb = window.ttcSupabase();

  var TYMY = ['A', 'B', 'C', 'D'];
  var SOUTEZ = { A: 'Okresní přebor', B: 'OS 1. třídy', C: 'OS 4. třídy', D: 'OS 5. třídy' };
  var DNY = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
  var DNY_DLOUHE = { 1: 'Po', 2: 'Út', 3: 'St', 4: 'Čt', 5: 'Pá', 6: 'So', 7: 'Ne' };
  // zápasy: všechny zbývající v sezóně; tréninky: do konce března (konec sezóny)
  var PREHLED_DNI = 30;   // Přehled a červené číslo hlídají jen nejbližších 30 dní (zbytek je v záložkách)
  function brzy(u) { var d = new Date(dnes()); d.setDate(d.getDate() + PREHLED_DNI); return u.datum <= isoDen(d); }
  function treninkyDo() { var d = dnes(); return (d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear()) + '-03-31'; }
  var KLIC_POZVANKA = 'ttc-pozvanka', KLIC_REGISTRACE = 'ttc-registrace';

  function ls(k, v) {   // localStorage bezpečně (v soukromém okně může chybět)
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    catch (e) { return null; }
  }
  var param = new URLSearchParams(location.search);
  if (param.get('pozvanka')) ls(KLIC_POZVANKA, param.get('pozvanka').replace(/[^a-zA-Z0-9]/g, ''));
  var pozvanka = ls(KLIC_POZVANKA);

  // ---------- stav ----------
  var user = null, ja = null;        // přihlášený uživatel a jeho řádek v clenove
  var D = null;                       // načtená data
  var ui = { pohled: 'prehled', detail: null, filtrTym: '' };
  var obnovaHesla = !!window.ttcObnovaHesla;   // přišel z odkazu „nové heslo“ v e-mailu

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function jmenoHezky(j) { var p = String(j || '').split(' '); return p.length > 1 ? p.slice(1).join(' ') + ' ' + p[0] : j; }   // „Šulák Jan“ -> „Jan Šulák“
  var tToast;
  function hlaska(text) {
    var t = document.getElementById('toast'); t.textContent = text; t.classList.add('is-videt');
    clearTimeout(tToast); tToast = setTimeout(function () { t.classList.remove('is-videt'); }, 2800);
  }
  function chyba(err) {
    var m = (err && err.message) || String(err);
    if (/row-level|permission/i.test(m)) m = 'na to nemáte oprávnění';
    hlaska('Nepovedlo se: ' + m);
    console.error(err);
  }
  function ok(res) { if (res && res.error) throw res.error; return res; }
  function json(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); }

  // ---------- datumy ----------
  function dnes() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function isoDen(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function zIso(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function hezkyDen(iso) { var d = zIso(iso); return DNY[d.getDay()] + ' ' + d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }
  function hezkyCas(c) { return String(c || '').slice(0, 5); }

  // ---------- kdo jsem a co smím (stejná pravidla hlídá databáze) ----------
  // role jsou seznam (clenove.role, migrace 06); starší databáze má jednu textovou roli
  function roleList(c) { return !c ? [] : Array.isArray(c.role) ? c.role : (c.role && c.role !== 'clen' ? [c.role] : []); }
  function maRoli(c, r) { return roleList(c).indexOf(r) >= 0; }
  // celé Interní: hráč ze soupisky (hrac_id), nebo správce/admin
  function plnyClen(c) { return !!c && !!c.schvaleno && (!!c.hrac_id || maRoli(c, 'spravce') || maRoli(c, 'admin')); }
  // do Interní smí i člen mimo soupisky (jen Tréninky a Ankety, migrace 11); editor mimo klub jen do Správy webu
  function maInterni(c) { return plnyClen(c) || (!!c && !!c.schvaleno && !maRoli(c, 'editor')); }
  function jsemHost() { return maInterni(ja) && !plnyClen(ja); }
  function ridiKlub() { return !!ja && (maRoli(ja, 'spravce') || maRoli(ja, 'admin')); }
  function mojeTymy() {
    if (!ja || !ja.hrac_id) return [];
    return D.soupisky.filter(function (s) { return s.hrac_id === ja.hrac_id; }).map(function (s) { return s.tym; });
  }
  function jsemKapitan(t) { return D.kapitani.some(function (k) { return k.tym === t && k.user_id === user.id; }); }
  function ridimTym(t) { return ridiKlub() || jsemKapitan(t); }
  function vidimTym(t) { return ridiKlub() || mojeTymy().indexOf(t) >= 0 || jsemKapitan(t); }
  function odpovidam(u) { return u.druh === 'trenink' || mojeTymy().indexOf(u.tym) >= 0; }
  var POPIS_ROLE = { admin: 'Admin', spravce: 'Správce klubu', editor: 'Editor' };
  // role, které jde přidělit (pořadí = pořadí zaškrtávátek); další role se přidají sem a do migrace
  var ROLE = [['spravce', 'Správce klubu', 'celý klub v Interní, členové, aktuality a fotogalerie'],
              ['editor', 'Editor', 'aktuality a fotogalerie'],
              ['admin', 'Admin', 'všechno včetně dat ze STIS a přidělování role admin']];
  function popisRole(c) {
    var kap = D.kapitani.filter(function (k) { return k.user_id === c.user_id; }).map(function (k) { return k.tym; });
    var p = roleList(c).map(function (r) { return POPIS_ROLE[r] || r; });
    if (kap.length) p.push('Kapitán ' + kap.join(', '));
    return p.length ? p.join(' · ') : 'Člen';
  }

  // ---------- načtení dat ----------
  function nactiData() {
    return Promise.all([
      json('data/zapasy.json'), json('data/hraci/index.json'),
      sb.from('clenove').select('*'),
      sb.from('soupisky').select('hrac_id, tym, jmeno'),
      sb.from('kapitani').select('tym, user_id'),
      sb.from('odpovedi').select('udalost, tym, user_id, odpoved, zmeneno'),
      sb.from('zapasy_zmeny').select('udalost, tym, datum, cas, duvod, zmeneno'),
      sb.from('sestavy').select('udalost, tym, hraci, potvrzena'),
      sb.from('treninky_zmeny').select('datum, zruseno, pozn'),
      sb.from('nastaveni').select('klic, hodnota'),
      sb.from('ankety').select('id, otazka, moznosti, vice, tym, uzavre, autor, vytvoreno').order('vytvoreno', { ascending: false }),
      sb.from('hlasy').select('anketa, user_id, moznost'),
      sb.from('treninky').select('*').order('datum').order('cas_od')
    ]).then(function (v) {
      for (var i = 2; i < 12; i++) ok(v[i]);
      if (v[12].error && !/treninky|schema cache|does not exist/i.test(v[12].error.message)) throw v[12].error;
      var nast = {};
      v[9].data.forEach(function (r) { nast[r.klic] = r.hodnota; });
      D = {
        zapasy: v[0] || [], hraci: v[1] || [], clenove: v[2].data, soupisky: v[3].data, kapitani: v[4].data,
        odpovedi: v[5].data, zmeny: {}, sestavy: {}, treninkyZmeny: {}, nastaveni: nast, ankety: v[10].data, hlasy: v[11].data,
        treninky: v[12].data || [], treninkyChybi: !!v[12].error
      };
      v[6].data.forEach(function (r) { D.zmeny[r.udalost] = r; });
      v[7].data.forEach(function (r) { D.sestavy[r.udalost] = r; });
      v[8].data.forEach(function (r) { D.treninkyZmeny[r.datum] = r; });
      ja = D.clenove.filter(function (c) { return c.user_id === user.id; })[0] || ja;
    });
  }
  function clen(uid) { return D.clenove.filter(function (c) { return c.user_id === uid; })[0]; }
  function clenHrace(hid) { return D.clenove.filter(function (c) { return c.hrac_id === hid && c.schvaleno; })[0]; }

  // ---------- události (zápasy z rozpisu + tréninky podle rozvrhu) ----------
  function udalosti() {
    var od = isoDen(dnes()), doIso = treninkyDo(), seznam = [];
    D.zapasy.forEach(function (z) {
      if (z.vysledek) return;
      var id = 'z:' + z.klic, zm = D.zmeny[id];
      var datum = zm ? zm.datum : z.datum, cas = zm ? hezkyCas(zm.cas) : z.cas;
      if (datum < od) return;
      seznam.push({ id: id, druh: 'zapas', tym: z.tym, kolo: z.kolo, datum: datum, cas: cas, souper: z.doma ? z.hoste : z.domaci, misto: z.misto || '',
        doma: z.doma, puvodni: zm ? hezkyDen(z.datum) + ' ' + z.cas : '', duvod: zm ? zm.duvod : '', zmeneno: zm ? zm.zmeneno : null });
    });
    D.treninky.forEach(function (t) {
      if (t.datum < od) return;
      seznam.push({ id: 't:' + t.id, tid: t.id, serie: t.serie, druh: 'trenink', tym: null, datum: t.datum, cas: hezkyCas(t.cas_od),
        casDo: t.cas_do ? hezkyCas(t.cas_do) : '', misto: t.misto || '', zruseno: !!t.zruseno, pozn: t.pozn || '' });
    });
    return seznam.sort(function (a, b) { return (a.datum + a.cas).localeCompare(b.datum + b.cas); });
  }
  function udalost(id) { return udalosti().filter(function (u) { return u.id === id; })[0]; }
  // platné odpovědi (u přeloženého zápasu jen ty po přeložení)
  function odpovedi(u) {
    var o = {};
    D.odpovedi.forEach(function (r) {
      if (r.udalost !== u.id) return;
      if (u.zmeneno && new Date(r.zmeneno) < new Date(u.zmeneno)) return;
      o[r.user_id] = r.odpoved;
    });
    return o;
  }
  // kdo má na událost odpovídat: soupiska týmu (zápas) / všichni schválení členové (trénink)
  function pozvani(u) {
    if (u.druh === 'trenink') return D.clenove.filter(maInterni).map(function (c) { return { jmeno: c.jmeno, uid: c.user_id }; });
    return D.soupisky.filter(function (s) { return s.tym === u.tym; }).map(function (s) {
      var c = clenHrace(s.hrac_id); return { jmeno: c ? c.jmeno : s.jmeno, uid: c ? c.user_id : null };
    });
  }

  // ---------- vykreslení: karty ----------
  function nazev(u) {
    if (u.druh === 'trenink') return 'Trénink' + (u.misto ? ' · ' + u.misto : '');
    var my = 'TTC Bystřice' + (u.tym === 'A' ? '' : ' ' + u.tym);
    return u.doma ? my + ' – ' + u.souper : u.souper + ' – ' + my;
  }
  function inicialy(j) { var p = jmenoHezky(j).split(' '); return ((p[0] || '')[0] || '') + ((p[p.length - 1] || '')[0] || ''); }
  // kolečko s profilovkou, jinak s iniciálami
  function fotoClena(c) { return c && c.foto ? sb.storage.from('profily').getPublicUrl(c.foto).data.publicUrl : ''; }
  function avatar(c, velky) {
    var url = fotoClena(c);
    return '<i class="' + (velky ? 'cl-avatar cl-avatar--velky' : '') + '"' + (url ? ' style="background-image:url(\'' + esc(url) + '\')"' : '') + '>' +
      (url ? '' : esc(inicialy(c.jmeno))) + '</i>';
  }
  function mapa(misto) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(misto); }
  // výrazný blok uprostřed karty: den, čas, kdo s kým, kde
  function termin(u) {
    var misto = u.druh === 'trenink' ? u.misto : u.misto;
    return '<div class="cl-termin"><div class="cl-termin__den">' + hezkyDen(u.datum) + '</div>' +
      '<div class="cl-termin__cas">' + esc(u.cas) + (u.casDo ? '<small>–' + esc(u.casDo) + '</small>' : '') + '</div>' +
      '<div class="cl-termin__tymy">' + esc(u.druh === 'trenink' ? 'Trénink' : nazev(u)) + '</div>' +
      '<div class="cl-termin__misto">' + (u.druh === 'zapas' ? (u.doma ? '🏠 doma' : '🚗 venku') + (misto ? ' · ' : '') : '📍 ') +
      (misto ? '<a href="' + mapa(misto) + '" target="_blank" rel="noopener">' + esc(misto) + '</a>' : (u.druh === 'zapas' ? '' : 'místo neuvedeno')) + '</div></div>';
  }
  // hlasování jako ve WhatsAppu: řádek = možnost, kolečko, kdo hlasoval, počet, pruh
  function hlasovani(u, muzu) {
    var o = odpovedi(u), moje = o[user.id];
    var volby = u.druh === 'trenink' ? [['ano', 'Přijdu'], ['ne', 'Nepřijdu']] : [['ano', 'Můžu'], ['mozna', 'Možná'], ['ne', 'Nemůžu']];
    var kdo = {}; volby.forEach(function (v) { kdo[v[0]] = []; });
    Object.keys(o).forEach(function (uid) { var c = clen(uid); if (c && kdo[o[uid]]) kdo[o[uid]].push(c); });
    var celkem = Object.keys(o).filter(function (uid) { return kdo[o[uid]]; }).length || 1;
    return '<div class="cl-wa">' + volby.map(function (v) {
      var lide = kdo[v[0]], tag = muzu ? 'button type="button" data-odp="' + esc(u.id) + '|' + v[0] + '"' : 'div';
      return '<' + tag + ' class="cl-wa__volba' + (moje === v[0] ? ' is-moje' : '') + '">' +
        '<span class="cl-wa__radek"><span class="chk"></span><span class="cl-wa__txt">' + v[1] + '</span>' +
        '<span class="cl-wa__lide" title="' + esc(lide.map(function (c) { return jmenoHezky(c.jmeno); }).join(', ')) + '">' +
        lide.slice(0, 3).map(avatar).join('') + '</span>' +
        '<span class="cl-wa__n">' + lide.length + '</span></span>' +
        '<span class="cl-wa__bar"><span style="width:' + Math.round(lide.length / celkem * 100) + '%"></span></span></' + (muzu ? 'button' : 'div') + '>';
    }).join('') + '</div>';
  }
  function karta(u, vDetailu) {
    var o = odpovedi(u), moje = o[user.id], muzu = odpovidam(u), s = D.sestavy[u.id], horni = '';
    if (u.druh === 'zapas' && s && s.potvrzena && muzu) {
      horni = s.hraci.indexOf(user.id) >= 0 ? '<span class="cl-hraje cl-hraje--ano">✓ Hraješ — sestava potvrzena</span>'
        : '<span class="cl-hraje cl-hraje--ne">Tentokrát nehraješ</span>';
    }
    if (u.puvodni) horni = '<span class="cl-hraje cl-hraje--prelozeno">⇄ Přeloženo z ' + esc(u.puvodni) + (u.duvod ? ' — ' + esc(u.duvod) : '') + '</span> ' + horni;
    if (u.pozn && !u.zruseno) horni += '<p class="cl-otazka">📌 ' + esc(u.pozn) + '</p>';
    var telo = u.zruseno ? '<p class="cl-otazka" style="text-align:center"><strong>Zrušeno</strong>' + (u.pozn ? ' — ' + esc(u.pozn) : ' — trénink nebude.') + '</p>'
      : (horni ? '<div class="cl-horni">' + horni + '</div>' : '') + hlasovani(u, muzu);
    return '<div class="cl-karta' + (muzu && !moje && !u.zruseno ? ' is-ceka' : '') + (u.zruseno ? ' is-zruseno' : '') + '">' +
      '<div class="cl-meta">' + (u.druh === 'trenink' ? '💪 Trénink' : '🏓 Zápas · <b>Tým ' + u.tym + '</b> · ' + SOUTEZ[u.tym] + ' · ' + esc(u.kolo) + '. kolo') + '</div>' +
      termin(u) + telo +
      (vDetailu || u.zruseno ? '' : '<button type="button" class="cl-wa__detail" data-detail="' + esc(u.id) + '">Detail</button>') +
      (u.druh === 'trenink' && ridiKlub() && !vDetailu ? '<div class="cl-akce" style="justify-content:center">' + (u.zruseno
        ? '<button type="button" class="btn btn--sm btn--ghost" data-obnovit="' + u.tid + '">Obnovit trénink</button>'
        : '<button type="button" class="btn btn--sm btn--ghost" data-zrusit="' + u.tid + '">Zrušit trénink</button>') + '</div>' : '') +
      '</div>';
  }
  function smimHlasovat(a) { return (!a.tym || mojeTymy().indexOf(a.tym) >= 0 || ridiKlub()) && !(a.uzavre && new Date(a.uzavre) < new Date()); }
  function hlasoval(a) { return D.hlasy.some(function (h) { return h.anketa === a.id && h.user_id === user.id; }); }
  function kartaAnkety(a) {
    var hl = D.hlasy.filter(function (h) { return h.anketa === a.id; });
    var celkem = hl.length || 1, smim = smimHlasovat(a), uzavrena = a.uzavre && new Date(a.uzavre) < new Date();
    var autor = clen(a.autor);
    return '<div class="cl-karta' + (smim && !hlasoval(a) ? ' is-ceka' : '') + '">' +
      '<div class="cl-meta">📊 Anketa · ' + (a.tym ? '<b>Tým ' + a.tym + '</b>' : 'celý klub') +
      (a.uzavre ? ' · ' + (uzavrena ? 'uzavřená' : 'uzavře se ' + hezkyDen(isoDen(new Date(a.uzavre)))) : '') + '</div>' +
      '<p class="cl-nadpis">' + esc(a.otazka) + '</p>' +
      '<p class="cl-pod">' + (uzavrena ? 'Hlasování skončilo.' : smim ? (a.vice ? 'Můžeš vybrat víc možností.' : 'Vyber jednu možnost.') : 'Hlasují jen hráči týmu ' + a.tym + '.') +
      (autor ? ' Založil(a): ' + esc(jmenoHezky(autor.jmeno)) : '') + '</p>' +
      a.moznosti.map(function (m, i) {
        var kdo = hl.filter(function (h) { return h.moznost === i; });
        var moje = kdo.some(function (h) { return h.user_id === user.id; });
        return '<button type="button" class="cl-moznost' + (moje ? ' is-moje' : '') + '"' + (smim ? ' data-hlas="' + a.id + '|' + i + '"' : ' disabled') +
          ' title="' + esc(kdo.map(function (h) { var c = clen(h.user_id); return c ? jmenoHezky(c.jmeno) : '?'; }).join(', ')) + '">' +
          '<span class="bar" style="width:' + Math.round(kdo.length / celkem * 100) + '%"></span>' +
          '<span class="chk"></span><span>' + esc(m) + '</span><span class="n">' + kdo.length + '</span></button>';
      }).join('') +
      '<div class="cl-souhrn"><span>Hlasovalo ' + new Set(hl.map(function (h) { return h.user_id; })).size + ' členů</span>' +
      '<button type="button" class="cl-odkaz" data-wa-anketa="' + a.id + '">Sdílet do WhatsAppu</button>' +
      (ridiKlub() || a.autor === user.id ? '<button type="button" class="cl-odkaz" data-smazat-anketu="' + a.id + '">Smazat</button>' : '') + '</div></div>';
  }

  // ---------- obrazovky ----------
  function taby() {
    var n = cekajici();
    var t = [['prehled', 'Přehled' + (n ? '<span class="cl-badge">' + n + '</span>' : '')], ['zapasy', 'Zápasy'], ['treninky', 'Tréninky'], ['ankety', 'Ankety']];
    if (jsemHost()) t.splice(1, 1);   // člen mimo soupisky: bez zápasů
    return '<div class="cl-taby">' + t.map(function (x) {
      return '<button type="button" data-pohled="' + x[0] + '"' + (ui.pohled === x[0] && !ui.detail ? ' class="is-active"' : '') + '>' + x[1] + '</button>';
    }).join('') + '</div>';
  }
  function cekajici() {
    return udalosti().filter(function (u) { return brzy(u) && odpovidam(u) && !u.zruseno && !odpovedi(u)[user.id]; }).length +
      D.ankety.filter(function (a) { return smimHlasovat(a) && !hlasoval(a); }).length;
  }

  function prehled() {
    var moje = udalosti().filter(function (u) { return brzy(u) && odpovidam(u) && !u.zruseno; });
    var ceka = moje.filter(function (u) { return !odpovedi(u)[user.id]; });
    var ankety = D.ankety.filter(function (a) { return smimHlasovat(a) && !hlasoval(a); });
    var hotovo = moje.filter(function (u) { return odpovedi(u)[user.id]; });
    var slovo = { ano: '✓ ano', mozna: '? možná', ne: '✗ ne' };
    var html = '';
    if (!ja.hrac_id && ridiKlub()) html += propojeni();
    if (jsemHost()) {
      html += '<div class="cl-karta"><p class="cl-pod" style="margin:0">Nejsi na soupisce žádného týmu, proto vidíš jen <b style="color:var(--white)">tréninky</b> a <b style="color:var(--white)">ankety pro celý klub</b>.' +
        (D.clenove.length < 2 ? ' <br>⚠ Správce webu ještě musí v Supabase spustit migraci 11 — do té doby tu nic neuvidíš.' : '') + '</p></div>';
    }
    html += '<h3 class="cl-h">Čeká na tvou odpověď — příštích ' + PREHLED_DNI + ' dní (' + (ceka.length + ankety.length) + ')</h3>' +
      (ceka.length + ankety.length ? ceka.slice(0, 5).map(function (u) { return karta(u); }).join('') + ankety.map(kartaAnkety).join('') +
        (ceka.length > 5 ? '<p class="cl-pod">…a dalších ' + (ceka.length - 5) + ' v záložkách Zápasy a Tréninky.</p>' : '')
        : '<div class="cl-karta"><p class="cl-nadpis">✓ Vše máš zodpovězeno</p><p class="cl-pod" style="margin:0">Až přibude zápas, trénink nebo anketa, uvidíš ji tady.</p></div>');
    if (hotovo.length) {
      html += '<h3 class="cl-h">Už odpovězeno</h3><div class="cl-karta">' + hotovo.map(function (u) {
        return '<div class="cl-radek"><span>' + hezkyDen(u.datum) + ' · ' + (u.druh === 'trenink' ? 'Trénink' : 'Zápas ' + u.tym + ' – ' + esc(u.souper)) + '</span>' +
          '<span>' + slovo[odpovedi(u)[user.id]] + ' · <button type="button" class="cl-odkaz" data-detail="' + esc(u.id) + '">změnit</button></span></div>';
      }).join('') + '</div>';
    }
    return html;
  }

  function seznamZapasu() {
    var tymy = TYMY.filter(vidimTym);
    if (!tymy.length) return '<p class="cl-prazdne">Nejsi na soupisce žádného týmu' + (ja.hrac_id ? '.' : ' — nebo ještě nemáš účet propojený se svým jménem (viz Přehled).') + '</p>';
    if (tymy.indexOf(ui.filtrTym) < 0) ui.filtrTym = '';
    var html = '<div class="album-nav cl-filtr">' + [['', 'Všechny']].concat(tymy.map(function (t) { return [t, 'Tým ' + t]; })).map(function (f) {
      return '<button type="button" class="album-nav__rok' + (ui.filtrTym === f[0] ? ' is-active' : '') + '" data-filtr="' + f[0] + '">' + f[1] + '</button>';
    }).join('') + '</div>';
    var vse = udalosti();
    tymy.forEach(function (t) {
      if (ui.filtrTym && ui.filtrTym !== t) return;
      var z = vse.filter(function (u) { return u.tym === t; });
      html += '<h3 class="cl-h">Tým ' + t + ' · ' + SOUTEZ[t] + (jsemKapitan(t) ? ' · jsi kapitán' : '') + '</h3>' +
        (z.length ? z.map(function (u) { return karta(u); }).join('') : '<p class="cl-prazdne">Žádný další zápas v této sezóně.</p>');
    });
    return html;
  }

  // ---------- tréninky: kalendář, vytváření (jako v Google Kalendáři), seznam ----------
  var MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  var VE_DNE = { 1: 'v pondělí', 2: 'v úterý', 3: 've středu', 4: 've čtvrtek', 5: 'v pátek', 6: 'v sobotu', 7: 'v neděli' };
  function denTydne(iso) { var g = zIso(iso).getDay(); return g === 0 ? 7 : g; }
  function plusDny(iso, n) { var d = zIso(iso); d.setDate(d.getDate() + n); return isoDen(d); }
  function treninkyDne(iso) { return D.treninky.filter(function (t) { return t.datum === iso; }); }

  function kalendar() {
    var m = ui.mesic || isoDen(dnes()).slice(0, 7), r = +m.slice(0, 4), mes = +m.slice(5, 7) - 1;
    var prvni = new Date(r, mes, 1), pocet = new Date(r, mes + 1, 0).getDate();
    var posun = (prvni.getDay() + 6) % 7, dnesIso = isoDen(dnes());
    var bunky = '';
    for (var k = 0; k < posun; k++) bunky += '<span></span>';
    for (var d = 1; d <= pocet; d++) {
      var iso = r + '-' + String(mes + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      var t = treninkyDne(iso), aktivni = t.filter(function (x) { return !x.zruseno; });
      var cls = (iso === dnesIso ? ' is-dnes' : '') + (iso < dnesIso ? ' is-minule' : '') +
        (aktivni.length ? ' is-trenink' : t.length ? ' is-zruseno' : '') + (ui.novyDatum === iso && ui.novyTrenink ? ' is-vybrany' : '');
      var klik = t.length ? ' data-detail="t:' + t[0].id + '"' : (ridiKlub() && iso >= dnesIso ? ' data-novy-den="' + iso + '"' : '');
      bunky += '<button type="button" class="cl-kal__den' + cls + '"' + klik + (klik ? '' : ' disabled') +
        ' title="' + (t.length ? (aktivni.length ? 'Trénink ' + hezkyCas(t[0].cas_od) : 'Zrušený trénink') : '') + '">' + d + '</button>';
    }
    var pred = isoDen(new Date(r, mes - 1, 1)).slice(0, 7), dalsi = isoDen(new Date(r, mes + 1, 1)).slice(0, 7);
    return '<div class="cl-karta cl-kal"><div class="cl-kal__hlava"><button type="button" class="cl-kal__sipka" data-mesic="' + pred + '" aria-label="Předchozí měsíc">‹</button>' +
      '<strong>' + MESICE[mes] + ' ' + r + '</strong><button type="button" class="cl-kal__sipka" data-mesic="' + dalsi + '" aria-label="Další měsíc">›</button></div>' +
      '<div class="cl-kal__mrizka">' + ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map(function (x) { return '<b>' + x + '</b>'; }).join('') + bunky + '</div>' +
      '<p class="cl-kal__legenda"><span class="is-trenink"></span> trénink <span class="is-zruseno"></span> zrušený' +
      (ridiKlub() ? ' · klepnutím na volný den vytvoříš trénink' : '') + '</p></div>';
  }

  // termíny podle formuláře „Nový trénink“
  function terminyZFormulare(f) {
    var start = f.datum.value, typ = f.opakovani.value, konec = f.do.value || start, out = [];
    if (!start) return out;
    if (typ === 'ne') return [start];
    var dny = Array.prototype.filter.call(f.querySelectorAll('[name=den]'), function (x) { return x.checked; }).map(function (x) { return +x.value; });
    for (var iso = start, n = 0; iso <= konec && out.length < 200 && n < 800; iso = plusDny(iso, 1), n++) {
      var rozdil = Math.round((zIso(iso) - zIso(start)) / 86400000);
      if (typ === 'tyden' && rozdil % 7 === 0) out.push(iso);
      if (typ === '2tyden' && rozdil % 14 === 0) out.push(iso);
      if (typ === 'dny' && dny.indexOf(denTydne(iso)) >= 0) out.push(iso);
    }
    return out;
  }
  function aktualizujNovyTrenink(f) {
    var den = f.datum.value ? denTydne(f.datum.value) : 3;
    var sel = f.opakovani, zvol = sel.value;
    sel.options[1].textContent = 'Týdně ' + VE_DNE[den];
    sel.options[2].textContent = 'Každé 2 týdny ' + VE_DNE[den];
    f.querySelector('.cl-opak-do').hidden = zvol === 'ne';
    f.querySelector('.cl-opak-dny').hidden = zvol !== 'dny';
    var t = terminyZFormulare(f);
    f.querySelector('.cl-opak-nahled').innerHTML = t.length
      ? 'Vytvoří se <b>' + t.length + '</b> ' + (t.length === 1 ? 'trénink' : t.length < 5 ? 'tréninky' : 'tréninků') + ': ' +
        t.slice(0, 6).map(hezkyDen).join(', ') + (t.length > 6 ? ' … ' + hezkyDen(t[t.length - 1]) : '')
      : 'Vyber datum.';
    f.querySelector('button[type=submit]').textContent = t.length > 1 ? 'Vytvořit ' + t.length + ' tréninků' : 'Vytvořit trénink';
  }
  function formularTreninku() {
    var posledni = D.treninky[D.treninky.length - 1] || {};
    var datum = ui.novyDatum || isoDen(dnes()), den = denTydne(datum);
    return '<form class="cl-karta cl-form cl-novy-trenink" id="novy-trenink"><p class="cl-nadpis" style="margin-bottom:12px">Nový trénink</p>' +
      '<div class="cl-clen__radky"><label>Datum<input type="date" name="datum" required value="' + datum + '" min="' + isoDen(dnes()) + '"></label>' +
      '<label>Od<input type="time" name="od" required step="900" value="' + esc(posledni.cas_od ? hezkyCas(posledni.cas_od) : '18:00') + '"></label>' +
      '<label>Do<input type="time" name="dok" step="900" value="' + esc(posledni.cas_do ? hezkyCas(posledni.cas_do) : '20:00') + '"></label></div>' +
      '<label>Opakování<select name="opakovani"><option value="ne">Neopakuje se</option><option value="tyden">Týdně ' + VE_DNE[den] + '</option>' +
      '<option value="2tyden">Každé 2 týdny ' + VE_DNE[den] + '</option><option value="dny">Vybrané dny v týdnu…</option></select></label>' +
      '<div class="cl-opak-dny" hidden><span class="cl-pod">Dny</span><div class="cl-dny">' + [1, 2, 3, 4, 5, 6, 7].map(function (d) {
        return '<label><input type="checkbox" name="den" value="' + d + '"' + (d === den ? ' checked' : '') + '> ' + DNY_DLOUHE[d] + '</label>';
      }).join('') + '</div></div>' +
      '<label class="cl-opak-do" hidden>Opakovat do<input type="date" name="do" value="' + treninkyDo() + '"></label>' +
      '<label>Místo<input type="text" name="misto" maxlength="80" value="' + esc(posledni.misto || 'herna ZŠ Bystřice') + '"></label>' +
      '<label>Poznámka (nepovinné)<input type="text" name="pozn" maxlength="120" placeholder="např. vánoční turnaj ve čtyřhře"></label>' +
      '<p class="cl-pod cl-opak-nahled" style="margin:0 0 10px"></p>' +
      '<div class="cl-akce"><button type="submit" class="btn btn--sm">Vytvořit trénink</button><button type="button" class="btn btn--sm btn--ghost" data-novy-zavrit>Zrušit</button></div></form>';
  }

  function seznamTreninku() {
    if (D.treninkyChybi) return '<p class="cl-prazdne">Tréninky ještě nejsou připravené — správce webu musí v Supabase spustit migraci 08.</p>';
    var t = udalosti().filter(function (u) { return u.druh === 'trenink'; });
    var html = '';
    if (ridiKlub()) {
      html += ui.novyTrenink ? formularTreninku()
        : '<div class="cl-akce" style="margin:-4px 0 14px"><button type="button" class="btn btn--sm" data-novy-trenink>+ Nový trénink</button></div>';
    }
    html += kalendar();
    html += '<h3 class="cl-h">Nejbližší tréninky</h3>' + (t.length ? t.slice(0, ui.vsechnyTreninky ? 999 : 6).map(function (u) { return karta(u); }).join('') +
      (t.length > 6 && !ui.vsechnyTreninky ? '<div class="cl-akce" style="justify-content:center"><button type="button" class="btn btn--sm btn--ghost" data-vsechny-treninky>Zobrazit všech ' + t.length + '</button></div>' : '')
      : '<p class="cl-prazdne">Žádný trénink v plánu' + (ridiKlub() ? ' — vytvoř ho tlačítkem „+ Nový trénink“ nebo klepnutím na den v kalendáři.' : ' (třeba je pauza).') + '</p>');
    return html;
  }

  function seznamAnket() {
    var kap = TYMY.filter(jsemKapitan), smim = ridiKlub() || kap.length;
    var pro = ridiKlub() ? [['', 'celý klub']].concat(TYMY.map(function (t) { return [t, 'Tým ' + t]; })) : kap.map(function (t) { return [t, 'Tým ' + t]; });
    return (smim
      ? '<form class="cl-karta cl-form" id="nova-anketa"><p class="cl-nadpis" style="margin-bottom:12px">Nová anketa</p>' +
        '<label>Otázka<input type="text" name="otazka" required maxlength="160"></label>' +
        '<label>Možnosti (každá na nový řádek, 2–8)<textarea name="moznosti" rows="4" required style="display:block;width:100%;margin-top:4px;padding:10px 12px;border-radius:10px;border:1px solid var(--card-border);background:#000;color:var(--white);font:inherit;resize:vertical"></textarea></label>' +
        '<label>Hlasují<select name="pro">' + pro.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select></label>' +
        '<label>Uzavřít (nepovinné)<input type="date" name="uzavre" min="' + isoDen(dnes()) + '"></label>' +
        '<label class="chk-radek"><input type="checkbox" name="vice"> Lze vybrat víc možností</label>' +
        '<div class="cl-akce"><button type="submit" class="btn btn--sm">Zveřejnit</button></div></form>'
      : '') +
      (D.ankety.length ? D.ankety.map(kartaAnkety).join('') : '<p class="cl-prazdne">Zatím žádné ankety.</p>');
  }

  function detail(u) {
    if (!u) return '<button type="button" class="cl-zpet" data-pohled="' + ui.pohled + '">← Zpět</button><p class="cl-prazdne">Událost už není v plánu.</p>';
    var o = odpovedi(u), ridim = u.druh === 'zapas' && ridimTym(u.tym);
    var skup = { ano: [], mozna: [], ne: [], nic: [], bez: [] };
    pozvani(u).forEach(function (p) {
      if (!p.uid) skup.bez.push(p); else skup[o[p.uid] || 'nic'].push(p);
    });
    var sloupec = function (nadpis, l) {
      return '<div><h4>' + nadpis + ' (' + l.length + ')</h4><ul>' + (l.length ? l.map(function (p) { return '<li>' + esc(jmenoHezky(p.jmeno)) + '</li>'; }).join('') : '<li style="color:var(--grey-dark)">—</li>') + '</ul></div>';
    };
    var html = '<button type="button" class="cl-zpet" data-pohled="' + ui.pohled + '">← Zpět</button>' + karta(u, true) +
      '<div class="cl-karta"><div class="cl-sloupce">' + sloupec(u.druh === 'trenink' ? 'Přijdou' : 'Můžou hrát', skup.ano) +
      (u.druh === 'zapas' ? sloupec('Možná', skup.mozna) : '') + sloupec(u.druh === 'trenink' ? 'Nepřijdou' : 'Nemůžou', skup.ne) +
      sloupec('Bez odpovědi', skup.nic) + (skup.bez.length ? sloupec('Zatím bez účtu', skup.bez) : '') + '</div>' +
      ((ridim || (u.druh === 'trenink' && ridiKlub())) && skup.nic.length + skup.bez.length
        ? '<div class="cl-akce"><button type="button" class="btn btn--sm btn--ghost" data-pripomenout="' + esc(u.id) + '">🔔 Připomenout ve WhatsAppu</button></div>' : '') +
      '</div>';
    if (u.druh === 'trenink' && ridiKlub()) {
      var tr = D.treninky.filter(function (x) { return x.id === u.tid; })[0] || {};
      var vSerii = u.serie ? D.treninky.filter(function (x) { return x.serie === u.serie && x.datum >= u.datum; }).length : 0;
      html += '<h3 class="cl-h">Upravit trénink</h3><form class="cl-karta cl-form" id="upravit-trenink">' +
        '<div class="cl-clen__radky"><label>Datum<input type="date" name="datum" required value="' + u.datum + '"></label>' +
        '<label>Od<input type="time" name="od" required step="900" value="' + esc(u.cas) + '"></label>' +
        '<label>Do<input type="time" name="dok" step="900" value="' + esc(u.casDo) + '"></label></div>' +
        '<label>Místo<input type="text" name="misto" maxlength="80" value="' + esc(tr.misto || '') + '"></label>' +
        '<label>Poznámka<input type="text" name="pozn" maxlength="120" value="' + esc(tr.pozn || '') + '"></label>' +
        '<div class="cl-akce"><button type="submit" class="btn btn--sm">Uložit</button>' +
        '<button type="button" class="btn btn--sm btn--ghost" data-smazat-trenink="' + u.tid + '">Smazat tento trénink</button>' +
        (vSerii > 1 ? '<button type="button" class="btn btn--sm btn--ghost" data-smazat-serii="' + u.tid + '">Smazat tento a dalších ' + (vSerii - 1) + ' v sérii</button>' : '') +
        '</div><p class="cl-pod" style="margin:10px 0 0">Na pauzu stačí smazat zbytek série — po pauze vytvoř nové tréninky.</p></form>';
    }
    if (u.druh !== 'zapas') return html;

    if (ridim) {
      html += '<h3 class="cl-h">Přeložit zápas</h3><form class="cl-karta cl-form" id="prelozit">' +
        (u.puvodni ? '<p class="cl-pod" style="margin-top:0">Původní termín z rozpisu: <b style="color:var(--white)">' + esc(u.puvodni) + '</b></p>' : '') +
        '<div class="cl-clen__radky"><label>Nový den<input type="date" name="datum" required value="' + u.datum + '"></label>' +
        '<label>Začátek<input type="time" name="cas" required value="' + esc(u.cas) + '" step="900"></label></div>' +
        '<label style="margin-top:12px">Důvod (uvidí hráči, nepovinné)<input type="text" name="duvod" maxlength="100" value="' + esc(u.duvod) + '" placeholder="např. soupeř nemá hernu"></label>' +
        '<div class="cl-akce"><button type="submit" class="btn btn--sm">Přeložit</button>' +
        (u.puvodni ? '<button type="button" class="btn btn--sm btn--ghost" data-zpet-termin="' + esc(u.id) + '">Vrátit původní termín</button>' : '') + '</div>' +
        '<p class="cl-pod" style="margin:10px 0 0">Po přeložení musí hráči odpovědět znovu. Přeložení je potřeba dohodnout se soupeřem a nahlásit svazu — tady se tím jen informují hráči.</p></form>';
    }

    var s = D.sestavy[u.id] || { hraci: [], potvrzena: false };
    if (ridim) {
      var kandidati = skup.ano.concat(skup.mozna);
      s.hraci.forEach(function (uid) { if (!kandidati.some(function (p) { return p.uid === uid; })) { var c = clen(uid); if (c) kandidati.push({ uid: uid, jmeno: c.jmeno }); } });
      html += '<h3 class="cl-h">Sestava</h3><form class="cl-karta cl-sestava" id="sestava">' +
        (kandidati.length ? kandidati.map(function (p) {
          var jinde = udalosti().filter(function (x) {   // stejný den v sestavě jiného týmu
            return x.id !== u.id && x.druh === 'zapas' && x.datum === u.datum && D.sestavy[x.id] && D.sestavy[x.id].hraci.indexOf(p.uid) >= 0;
          }).map(function (x) { return x.tym; });
          return '<label><input type="checkbox" name="hrac" value="' + p.uid + '"' + (s.hraci.indexOf(p.uid) >= 0 ? ' checked' : '') + '> ' +
            esc(jmenoHezky(p.jmeno)) + (jinde.length ? '<span class="cl-varovani">tento den už v sestavě ' + jinde.join(', ') + '</span>' : '') +
            '<small>' + (o[p.uid] === 'mozna' ? 'možná' : o[p.uid] === 'ano' ? 'může' : '') + '</small></label>';
        }).join('') : '<p class="cl-prazdne">Zatím nikdo nepotvrdil, že může hrát.</p>') +
        '<div class="cl-akce"><button type="submit" class="btn btn--sm">' + (s.potvrzena ? 'Uložit změnu sestavy' : 'Potvrdit sestavu') + '</button>' +
        '<button type="button" class="btn btn--sm btn--ghost" data-wa-zapas="' + esc(u.id) + '">Sdílet do WhatsAppu</button></div>' +
        (s.potvrzena ? '<p class="cl-pod" style="margin:10px 0 0">✓ Sestava je potvrzená — hráči ji vidí u zápasu.</p>' : '') + '</form>';
    } else if (s.potvrzena) {
      html += '<h3 class="cl-h">Sestava</h3><div class="cl-karta">' + s.hraci.map(function (uid) {
        var c = clen(uid); return '<div class="cl-radek"><span>' + esc(c ? jmenoHezky(c.jmeno) : '?') + '</span><span>hraje</span></div>';
      }).join('') + '</div>';
    }
    return html;
  }

  // ---------- Členové (správce, admin) ----------
  function odkazPozvanky() {
    var kod = D.nastaveni.pozvanka;
    return kod ? location.origin + location.pathname.replace(/[^/]*$/, '') + 'interni.html?pozvanka=' + encodeURIComponent(kod) : '';
  }
  function clenove() {
    var admin = maRoli(ja, 'admin'), odkaz = odkazPozvanky();
    var cekaji = D.clenove.filter(function (c) { return !c.schvaleno; });
    var schvaleni = D.clenove.filter(function (c) { return c.schvaleno; }).sort(function (a, b) { return a.jmeno.localeCompare(b.jmeno, 'cs'); });
    // přehled registrací: kolik hráčů oddílu už má účet a kdo ještě chybí
    var sUctem = {};
    D.clenove.forEach(function (c) { if (c.hrac_id) sUctem[c.hrac_id] = c.schvaleno ? 'ok' : 'ceka'; });
    var chybi = D.hraci.filter(function (h) { return !sUctem[h.id]; }).sort(function (a, b) { return a.jmeno.localeCompare(b.jmeno, 'cs'); });
    var maji = D.hraci.length - chybi.length;
    var html = '<h3 class="cl-h">Registrace</h3><div class="cl-karta">' +
      '<p class="cl-nadpis">Zaregistrováno ' + maji + ' z ' + D.hraci.length + ' hráčů oddílu</p>' +
      '<div class="stis-prubeh" style="margin:8px 0 10px"><span style="width:' + Math.round(maji / (D.hraci.length || 1) * 100) + '%"></span></div>' +
      '<p class="cl-pod" style="margin:0">Schváleno ' + schvaleni.length + ' členů' + (cekaji.length ? ' · <b style="color:var(--yellow)">čeká na schválení ' + cekaji.length + '</b>' : '') +
      (D.clenove.filter(function (c) { return !c.hrac_id; }).length ? ' · mimo seznam hráčů ' + D.clenove.filter(function (c) { return !c.hrac_id; }).length : '') + '</p>' +
      (chybi.length ? '<details style="margin-top:10px"><summary class="cl-odkaz" style="cursor:pointer">Kdo ještě nemá účet (' + chybi.length + ')</summary>' +
        '<p class="cl-pod" style="margin:8px 0 0">' + chybi.map(function (h) { return esc(jmenoHezky(h.jmeno)); }).join(', ') + '</p></details>' : '') +
      '</div>';
    html += '<h3 class="cl-h">Registrační odkaz</h3><div class="cl-karta">' +
      '<p class="cl-pod" style="margin-top:0">Pošlete ho členům (třeba do skupiny ve WhatsAppu). Každý si vybere své jméno, zadá e-mail a heslo — a vy ho tady schválíte.</p>' +
      '<input class="cl-kod" id="odkaz-pozvanky" readonly value="' + esc(odkaz) + '">' +
      '<div class="cl-akce"><button type="button" class="btn btn--sm" data-kopirovat>Zkopírovat</button>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-wa-pozvanka>Poslat do WhatsAppu</button>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-nova-pozvanka>Nový odkaz (starý přestane platit)</button></div></div>';

    html += '<h3 class="cl-h">Čekají na schválení (' + cekaji.length + ')</h3>' + (cekaji.length ? cekaji.map(function (c) {
      var t = c.hrac_id ? D.soupisky.filter(function (s) { return s.hrac_id === c.hrac_id; }).map(function (s) { return s.tym; }) : [];
      return '<div class="cl-karta cl-clen"><div class="cl-clen__hlava"><p class="cl-nadpis">' + esc(jmenoHezky(c.jmeno)) + '</p>' +
        '<span class="tag">' + (c.hrac_id ? (t.length ? 'soupiska ' + t.join(', ') : 'mimo soupisky') : 'není v seznamu hráčů') + '</span></div>' +
        '<p class="cl-pod" style="margin:0">Zaregistrován(a) ' + new Date(c.vytvoreno).toLocaleString('cs-CZ') + '. Zkontrolujte, že je to opravdu člen klubu.</p>' +
        '<div class="cl-akce"><button type="button" class="btn btn--sm" data-schvalit="' + c.user_id + '">Schválit</button>' +
        '<button type="button" class="btn btn--sm btn--nebezpeci" data-odebrat="' + c.user_id + '" data-zamitnout>Zamítnout</button></div></div>';
    }).join('') : '<p class="cl-prazdne">Nikdo nečeká.</p>');

    html += '<h3 class="cl-h">Kapitáni týmů</h3><div class="cl-karta cl-form">' + TYMY.map(function (t) {
      var naSoupisce = schvaleni.filter(function (c) { return c.hrac_id && D.soupisky.some(function (s) { return s.hrac_id === c.hrac_id && s.tym === t; }); });
      var kap = D.kapitani.filter(function (k) { return k.tym === t; })[0];
      return '<label>Tým ' + t + ' — ' + SOUTEZ[t] + '<select data-kapitan="' + t + '"><option value="">— nikdo —</option>' + naSoupisce.map(function (c) {
        return '<option value="' + c.user_id + '"' + (kap && kap.user_id === c.user_id ? ' selected' : '') + '>' + esc(jmenoHezky(c.jmeno)) + '</option>';
      }).join('') + '</select></label>';
    }).join('') + '<p class="cl-pod" style="margin:0">Na výběr jsou členové s účtem, kteří jsou na soupisce týmu.</p></div>';

    var chybi = soupiskyRozdil();
    html += '<h3 class="cl-h">Členové (' + schvaleni.length + ')</h3>' +
      '<div class="cl-karta"><p class="cl-pod" style="margin:0 0 10px">Soupisky se berou ze STIS. ' +
      (chybi ? 'Na webu jsou novější soupisky než v databázi (' + chybi + ' změn).' : 'Soupisky v databázi odpovídají STIS.') + '</p>' +
      '<button type="button" class="btn btn--sm' + (chybi ? '' : ' btn--ghost') + '" data-sync-soupisky>Aktualizovat soupisky</button></div>' +
      schvaleni.map(function (c) {
        var t = c.hrac_id ? D.soupisky.filter(function (s) { return s.hrac_id === c.hrac_id; }).map(function (s) { return s.tym; }) : [];
        var ja_sam = c.user_id === user.id, jeAdmin = maRoli(c, 'admin');
        var zamceno = ja_sam || (!admin && jeAdmin);
        return '<div class="cl-karta cl-clen"><div class="cl-clen__hlava"><p class="cl-nadpis">' + esc(jmenoHezky(c.jmeno)) + '</p>' +
          '<span class="tag">' + esc(popisRole(c)) + '</span></div>' +
          '<div class="cl-role">' + ROLE.map(function (r) {
            var zamek = zamceno || (r[0] === 'admin' && !admin);
            return '<label title="' + esc(r[2]) + '"' + (zamek ? ' class="is-zamceno"' : '') + '><input type="checkbox" data-role-clena="' + c.user_id + '" value="' + r[0] + '"' +
              (maRoli(c, r[0]) ? ' checked' : '') + (zamek ? ' disabled' : '') + '> ' + r[1] + '</label>';
          }).join('') + '</div>' +
          (ja_sam ? '<p class="cl-pod" style="margin:6px 0 0">Své role si změnit nemůžete (aby se nikdo omylem nezamkl).</p>' : '') +
          '<div class="cl-clen__tymy">Na soupisce: <b>' + (t.length ? t.join(' · ') : '—') + '</b>' +
          (plnyClen(c) ? '' : maInterni(c) ? ' <small>(v Interní vidí jen tréninky a ankety)</small>' : ' <small>(editor mimo klub — jen Správa webu)</small>') + '</div>' +
          (zamceno ? '' : '<div class="cl-akce"><button type="button" class="btn btn--sm btn--nebezpeci" data-odebrat="' + c.user_id + '">✕ Odebrat z Interní</button></div>') + '</div>';
      }).join('');
    // role a kapitáni se ukládají až tlačítkem (lišta se ukáže při první změně)
    html += '<div class="cl-ulozit" id="ulozit-clenove" hidden><span id="ulozit-pocet">Neuložené změny</span>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-zahodit-clenove>Zrušit</button>' +
      '<button type="button" class="btn btn--sm" data-ulozit-clenove>Uložit změny</button></div>';
    return html;
  }
  // rozdíly mezi formulářem Členové a databází: [{typ:'role', uid, role}] / [{typ:'kapitan', tym, uid}]
  function zmenyClenu() {
    var zmeny = [], videno = {};
    $app.querySelectorAll('[data-role-clena]').forEach(function (x) {
      var uid = x.getAttribute('data-role-clena'); if (videno[uid]) return; videno[uid] = true;
      var nove = Array.prototype.filter.call($app.querySelectorAll('[data-role-clena="' + uid + '"]'), function (y) { return y.checked; }).map(function (y) { return y.value; });
      var stare = roleList(clen(uid));
      if (nove.slice().sort().join() !== stare.slice().sort().join()) zmeny.push({ typ: 'role', uid: uid, role: nove });
    });
    $app.querySelectorAll('[data-kapitan]').forEach(function (x) {
      var t = x.getAttribute('data-kapitan'), k = D.kapitani.filter(function (y) { return y.tym === t; })[0];
      if ((k ? k.user_id : '') !== x.value) zmeny.push({ typ: 'kapitan', tym: t, uid: x.value });
    });
    return zmeny;
  }
  function ukazListuUlozeni() {
    var bar = document.getElementById('ulozit-clenove'); if (!bar) return;
    var n = zmenyClenu().length;
    bar.hidden = !n;
    document.getElementById('ulozit-pocet').textContent = 'Neuložené změny: ' + n;
  }
  function soupiskyRozdil() {   // kolik řádků soupisek se liší od data/hraci/index.json
    var web = {}, db = {}, n = 0;
    D.hraci.forEach(function (h) { (h.tymy || []).forEach(function (t) { web[h.id + '|' + t] = h.jmeno; }); });
    D.soupisky.forEach(function (s) { db[s.hrac_id + '|' + s.tym] = s.jmeno; });
    Object.keys(web).forEach(function (k) { if (db[k] !== web[k]) n++; });
    Object.keys(db).forEach(function (k) { if (!(k in web)) n++; });
    return D.hraci.length ? n : 0;
  }

  // propojení účtu se jménem ze soupisky (hlavně pro admina, který účet měl dřív)
  function vyberJmena(name, vybrany) {
    var obsazeno = {};
    D && D.clenove.forEach(function (c) { if (c.hrac_id && (!user || c.user_id !== user.id)) obsazeno[c.hrac_id] = true; });
    return '<select name="' + name + '" required><option value="">— vyberte své jméno —</option>' +
      (D ? D.hraci : []).slice().sort(function (a, b) { return a.jmeno.localeCompare(b.jmeno, 'cs'); }).map(function (h) {
        return '<option value="' + esc(h.id) + '"' + (obsazeno[h.id] ? ' disabled' : '') + (vybrany === h.id ? ' selected' : '') + '>' + esc(jmenoHezky(h.jmeno)) + (obsazeno[h.id] ? ' — už má účet' : '') + '</option>';
      }).join('') + '<option value="-"' + (vybrany === '-' ? ' selected' : '') + '>Nejsem v seznamu</option></select>';
  }
  // ---------- můj profil (interni.html#profil) ----------
  function profil() {
    var kap = TYMY.filter(jsemKapitan), tymy = mojeTymy();
    var maStatistiky = ja.hrac_id && D.hraci.some(function (h) { return h.id === ja.hrac_id; });
    var radek = function (k, v) { return '<div class="cl-radek"><span>' + k + '</span><span>' + v + '</span></div>'; };
    return '<h3 class="cl-h">Můj profil</h3><div class="cl-karta cl-profil">' +
      '<div class="cl-profil__hlava">' + avatar(ja, true) + '<div><p class="cl-nadpis">' + esc(jmenoHezky(ja.jmeno)) + '</p>' +
      '<p class="cl-pod" style="margin:0">' + esc(popisRole(ja)) + (tymy.length ? ' · tým ' + tymy.join(', ') : '') + '</p>' +
      (maStatistiky ? '<a class="btn btn--sm" style="margin-top:10px" href="hrac.html?id=' + encodeURIComponent(ja.hrac_id) + '">📊 Moje statistiky</a>' : '') +
      '</div></div>' +
      radek('E-mail', esc(user.email || '')) +
      radek('Týmy (soupiska STIS)', tymy.length ? tymy.join(', ') : '—') +
      (kap.length ? radek('Kapitán', kap.join(', ')) : '') + '</div>' +

      (ja.hrac_id || !ridiKlub() ? '' : '<h3 class="cl-h">Přiřadit jméno ze soupisky</h3><form class="cl-karta cl-login cl-form" id="profil-jmeno" style="max-width:none">' +
        '<p class="cl-pod" style="margin-top:0">Pokud jsi na soupisce, vyber své jméno — ukážou se ti zápasy tvých týmů. <b>Jde to jen jednou</b>, změnu pak udělá správce.</p>' +
        vyberJmena('hrac') + '<button type="submit" class="btn btn--sm">Přiřadit</button><p class="cl-msg" id="msg-jmeno"></p></form>') +

      (!maInterni(ja) ? '' : '<h3 class="cl-h">Profilová fotka</h3><form class="cl-karta cl-login" id="profil-foto" style="max-width:none">' +
      '<p class="cl-pod" style="margin-top:0">Ukáže se ostatním členům u tvých odpovědí. Fotka se sama ořízne na čtverec a zmenší.</p>' +
      '<input type="file" name="foto" accept="image/jpeg,image/png,image/webp,image/*" required>' +
      '<div class="cl-akce"><button type="submit" class="btn btn--sm">Nahrát fotku</button>' +
      (ja.foto ? '<button type="button" class="btn btn--sm btn--ghost" data-foto-pryc>Odebrat fotku</button>' : '') + '</div>' +
      '<p class="cl-msg" id="msg-foto"></p></form>') +

      '<h3 class="cl-h">E-mail</h3><form class="cl-karta cl-login" id="profil-email" style="max-width:none">' +
      '<label>Nový e-mail<input type="email" name="email" required autocomplete="email" value="' + esc(user.email || '') + '"></label>' +
      '<button type="submit" class="btn btn--sm">Změnit e-mail</button>' +
      '<p class="cl-pod" style="margin:8px 0 0">Pokud ti přijde potvrzovací e-mail, změna platí až po kliknutí na odkaz v něm. Přihlašuješ se pak novým e-mailem.</p>' +
      '<p class="cl-msg" id="msg-email"></p></form>' +

      '<h3 class="cl-h">Heslo</h3><form class="cl-karta cl-login" id="profil-heslo" style="max-width:none">' +
      '<label>Nové heslo (aspoň 8 znaků)<input type="password" name="heslo1" minlength="8" required autocomplete="new-password"></label>' +
      '<label>Nové heslo znovu<input type="password" name="heslo2" minlength="8" required autocomplete="new-password"></label>' +
      '<button type="submit" class="btn btn--sm">Změnit heslo</button><p class="cl-msg" id="msg-heslo"></p></form>';
  }
  // profilovka: oříznout na čtverec 400×400 a uložit jako JPEG
  function ctverec(file) {
    return new Promise(function (hotovo, chyba) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var n = Math.min(img.width, img.height), c = document.createElement('canvas'), S = 400;
        c.width = c.height = S;
        c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2, n, n, 0, 0, S, S);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? hotovo(b) : chyba(new Error('Fotku se nepodařilo zpracovat')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { chyba(new Error('Soubor není obrázek')); };
      img.src = url;
    });
  }
  function msgV(id, text, dobre) { var m = document.getElementById(id); if (m) { m.textContent = text; m.classList.toggle('is-ok', !!dobre); } }

  function propojeni() {
    return '<form class="cl-karta cl-login cl-propojit" id="propojit" style="max-width:none"><p class="cl-nadpis">Propojte účet se svým jménem</p>' +
      '<p class="cl-pod">Podle jména ze soupisky STIS se vám ukážou zápasy vašich týmů.</p>' + vyberJmena('hrac') +
      '<label class="cl-jine-jmeno" hidden>Vaše jméno (příjmení a jméno)<input type="text" name="jmeno" maxlength="60"></label>' +
      '<button type="submit" class="btn btn--sm">Uložit</button></form>';
  }

  // červené číslo „čeká na schválení“ u záložky Členové a u „Správa webu“ v hlavičce
  function oznacCekajici() {
    var n = ridiKlub() && D && D.clenove ? D.clenove.filter(function (c) { return !c.schvaleno; }).length : 0;
    [['tab-btn-clenove', 'Členové'], ['nav-sprava', null]].forEach(function (x) {
      var el = document.getElementById(x[0]); if (!el) return;
      var b = el.querySelector('.cl-badge');
      if (!n) { if (b) b.remove(); return; }
      if (!b) { b = document.createElement('span'); b.className = 'cl-badge'; el.appendChild(b); }
      b.textContent = n; b.title = n + ' čeká na schválení';
    });
  }
  function vykresli() {
    if (!ja || !ja.schvaleno) return;
    if (REZIM === 'sprava') {
      oznacCekajici();
      $app.innerHTML = ridiKlub() ? clenove() : '<p class="cl-prazdne">Členy spravuje správce klubu nebo admin.</p>';
      return;
    }
    oznacCekajici();
    if (!maInterni(ja)) {   // editor mimo klub: jen vlastní profil, bez Interní
      $app.innerHTML = '<div class="cl-akce" style="margin:0 0 10px"><a class="btn btn--sm btn--ghost" href="sprava.html">← Správa webu</a></div>' + profil();
      return;
    }
    if (ui.pohled === 'clenove' || (ui.pohled === 'zapasy' && jsemHost())) ui.pohled = 'prehled';
    var obsah = ui.detail ? detail(udalost(ui.detail))
      : { prehled: prehled, zapasy: seznamZapasu, treninky: seznamTreninku, ankety: seznamAnket, clenove: clenove, profil: profil }[ui.pohled]();
    $app.innerHTML = '<div class="cl-hlava"><h1>Ahoj, ' + esc(String(ja.jmeno).split(' ').slice(-1)[0]) + ' 👋</h1>' +
      '<span class="tag">' + esc(popisRole(ja)) + (mojeTymy().length ? ' · ' + mojeTymy().join(', ') : '') + '</span></div>' + taby() + obsah;
    var nf = document.getElementById('novy-trenink'); if (nf) aktualizujNovyTrenink(nf);
  }

  // ---------- přihlášení, registrace, čekání ----------
  function obrazovkaPrihlaseni(zprava) {
    $app.innerHTML = '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Interní</h1>' +
      '<p class="cl-pod">Ankety na zápasy a tréninky, sestavy a klubové ankety. Přihlaste se svým účtem.</p>' +
      '<form id="login"><label>E-mail<input type="email" name="email" autocomplete="username" required></label>' +
      '<label>Heslo<input type="password" name="heslo" autocomplete="current-password" required></label>' +
      '<button type="button" class="cl-odkaz zapomenute-heslo" data-zapomenute>Zapomenuté heslo?</button>' +
      '<button type="submit" class="btn" style="width:100%">Přihlásit se</button><p class="cl-msg" id="msg">' + esc(zprava || '') + '</p></form>' +
      '<div class="cl-odkazy">' +
      (pozvanka ? '<button type="button" class="cl-odkaz" data-registrace>Nemám účet — registrace</button>' : '<span class="cl-pod" style="margin:0">Nemáte účet? Požádejte správce o registrační odkaz.</span>') +
      '</div></div>';
  }
  function obrazovkaRegistrace() {
    $app.innerHTML = '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Registrace</h1>' +
      '<p class="cl-pod">Interní sekce TTC Bystřice (zápasy, tréninky, ankety). Po registraci vás ještě schválí správce oddílu.</p>' +
      '<form id="registrace"><label>Kdo jste?' + vyberJmena('hrac') + '</label>' +
      '<label class="cl-jine-jmeno" hidden>Vaše jméno (příjmení a jméno)<input type="text" name="jmeno" maxlength="60"></label>' +
      '<label>E-mail<input type="email" name="email" autocomplete="username" required></label>' +
      '<label>Heslo (aspoň 8 znaků)<input type="password" name="heslo" minlength="8" autocomplete="new-password" required></label>' +
      '<label>Heslo znovu<input type="password" name="heslo2" minlength="8" autocomplete="new-password" required></label>' +
      '<label class="chk-radek"><input type="checkbox" name="souhlas" required> Souhlasím, aby oddíl pro účely Interní uchovával mé jméno, e-mail a odpovědi (vidí je jen členové klubu).</label>' +
      '<button type="submit" class="btn" style="width:100%">Vytvořit účet</button><p class="cl-msg" id="msg"></p></form>' +
      '<div class="cl-odkazy"><button type="button" class="cl-odkaz" data-prihlaseni>Už mám účet — přihlásit</button></div></div>';
  }
  function obrazovkaCekani() {
    $app.innerHTML = '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Skoro hotovo ✓</h1>' +
      '<p class="cl-pod">Účet <b style="color:var(--white)">' + esc(ja.jmeno) + '</b> je vytvořený a čeká na schválení správcem oddílu. ' +
      'Jakmile vás schválí, uvidíte tady zápasy, tréninky a ankety.</p>' +
      '<div class="cl-akce"><button type="button" class="btn btn--sm" data-znovu>Zkontrolovat znovu</button><button type="button" class="btn btn--sm btn--ghost" data-odhlasit>Odhlásit</button></div></div>';
  }
  function obrazovkaBezClenstvi() {
    $app.innerHTML = '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Dokončete registraci</h1>' +
      (pozvanka ? '<form id="dokoncit"><p class="cl-pod">Vyberte, kdo jste:</p>' + vyberJmena('hrac') +
        '<label class="cl-jine-jmeno" hidden>Vaše jméno (příjmení a jméno)<input type="text" name="jmeno" maxlength="60"></label>' +
        '<button type="submit" class="btn" style="width:100%">Pokračovat</button><p class="cl-msg" id="msg"></p></form>'
        : '<p class="cl-pod">Tento účet zatím není v Interní. Otevřete registrační odkaz od správce oddílu.</p>') +
      '<div class="cl-odkazy"><button type="button" class="cl-odkaz" data-odhlasit>Odhlásit</button></div></div>';
  }
  function obrazovkaNoveHeslo() {
    var em = user && user.email ? user.email : '';
    $app.innerHTML = '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Nové heslo</h1>' +
      '<p class="cl-pod">Zadejte nové heslo' + (em ? ' pro účet <b style="color:var(--white)">' + esc(em) + '</b>' : '') + '. Potom se jím přihlásíte.</p>' +
      '<form id="nove-heslo"><input type="email" name="email" autocomplete="username" value="' + esc(em) + '" hidden>' +
      '<label>Nové heslo (aspoň 8 znaků)<input type="password" name="heslo" minlength="8" autocomplete="new-password" required></label>' +
      '<label>Nové heslo znovu<input type="password" name="heslo2" minlength="8" autocomplete="new-password" required></label>' +
      '<button type="submit" class="btn" style="width:100%">Uložit nové heslo</button><p class="cl-msg" id="msg"></p></form></div>';
  }
  function msg(text, dobre) { var m = document.getElementById('msg'); if (m) { m.textContent = text; m.classList.toggle('is-ok', !!dobre); } }

  function hracZFormulare(f) {
    var hid = f.hrac.value;
    if (hid === '-') return { hrac_id: null, jmeno: (f.jmeno.value || '').trim() };
    var h = D.hraci.filter(function (x) { return x.id === hid; })[0];
    return { hrac_id: hid, jmeno: h ? h.jmeno : '' };
  }
  function registrovat(kod, r) {
    return sb.rpc('registrovat_clena', { kod: kod || null, p_hrac_id: r.hrac_id, p_jmeno: r.jmeno }).then(ok);
  }

  // Po přihlášení: zjistit, jestli je uživatel člen / čeká / nemá členství
  function start() {
    if (obnovaHesla) return obrazovkaNoveHeslo();
    return sb.from('clenove').select('*').eq('user_id', user.id).maybeSingle().then(function (res) {
      ok(res); ja = res.data;
      if (REZIM === 'sprava' && (!ja || !ja.schvaleno)) { $app.innerHTML = '<p class="cl-prazdne">Členy spravuje správce klubu nebo admin.</p>'; return; }
      var cekaReg = null; try { cekaReg = JSON.parse(ls(KLIC_REGISTRACE) || 'null'); } catch (e) { /* nic */ }
      if (!ja && cekaReg && pozvanka) {   // registrace po potvrzení e-mailu
        return registrovat(pozvanka, cekaReg).then(function () { ls(KLIC_REGISTRACE, null); return start(); });
      }
      if (!ja) return json('data/hraci/index.json').then(function (h) { D = { hraci: h, clenove: [] }; obrazovkaBezClenstvi(); });
      if (!ja.schvaleno) return obrazovkaCekani();
      if (REZIM === 'interni' && !maInterni(ja) && location.hash !== '#profil') {
        if (maRoli(ja, 'editor')) { location.replace('sprava.html'); return; }
        $app.innerHTML = '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Interní</h1><p class="cl-pod">Interní je jen pro hráče klubu ze soupisek STIS. ' +
          'Tvůj účet zatím k žádnému hráči přiřazený není — přiřadí ho správce oddílu.</p></div>';
        return;
      }
      ls(KLIC_POZVANKA, null); ls(KLIC_REGISTRACE, null);
      return nactiData().then(vykresli);
    }).catch(function (err) {
      var m = (err && err.message) || String(err);
      if (/schema cache|does not exist|registrovat_clena/i.test(m)) m = 'Databáze pro Interní ještě není připravená — správce webu musí v Supabase spustit migraci 05 (zapisky.md, sekce 14).';
      $app.innerHTML = '<div class="cl-karta"><p class="cl-nadpis">Interní se nepodařilo načíst</p><p class="cl-pod">' + esc(m) +
        '</p><button type="button" class="btn btn--sm" data-znovu>Zkusit znovu</button></div>';
    });
  }
  function obnov() { return nactiData().then(vykresli).catch(chyba); }

  // ---------- události: kliknutí ----------
  $app.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var d = b.dataset, u;
    if ('odhlasit' in d) { sb.auth.signOut().then(function () { user = ja = D = null; obrazovkaPrihlaseni(); }); return; }
    if ('znovu' in d) { start(); return; }
    if ('registrace' in d) { json('data/hraci/index.json').then(function (h) { D = { hraci: h, clenove: [] }; obrazovkaRegistrace(); }); return; }
    if ('prihlaseni' in d) { obrazovkaPrihlaseni(); return; }
    if ('zapomenute' in d) {
      var em = ($app.querySelector('[name=email]') || {}).value;
      if (!em) { msg('Napište nahoře svůj e-mail a klikněte znovu na „Zapomenuté heslo?“.'); return; }
      sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname }).then(ok)
        .then(function () { msg('Poslali jsme vám e-mail s odkazem na nastavení nového hesla.', true); })
        .catch(function (err) { msg('Nepovedlo se: ' + ((err && err.message) || err)); });
      return;
    }
    if ('fotoPryc' in d) {
      var st = ja.foto;
      sb.rpc('nastavit_profilovku', { p_cesta: null }).then(ok).then(function () {
        if (st) sb.storage.from('profily').remove([st]);
        hlaska('Fotka odebrána'); return start();
      }).catch(chyba);
      return;
    }
    if (d.pohled) {
      ui.pohled = d.pohled; ui.detail = null;
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      vykresli(); window.scrollTo(0, 0); return;
    }
    if (d.detail) { ui.detail = d.detail; vykresli(); window.scrollTo(0, 0); return; }
    if (d.filtr !== undefined) { ui.filtrTym = d.filtr; vykresli(); return; }

    if (d.odp) {
      var p = d.odp.split('|'); u = udalost(p[0]); if (!u) return;
      var moje = odpovedi(u)[user.id];
      var q = moje === p[1]
        ? sb.from('odpovedi').delete().eq('udalost', u.id).eq('user_id', user.id)
        : sb.from('odpovedi').upsert({ udalost: u.id, tym: u.tym, user_id: user.id, odpoved: p[1], zmeneno: new Date().toISOString() }, { onConflict: 'udalost,user_id' });
      q.then(ok).then(function () { hlaska(moje === p[1] ? 'Odpověď zrušena' : 'Odpověď uložena ✓'); return obnov(); }).catch(chyba);
      return;
    }
    if (d.hlas) {
      var h = d.hlas.split('|'), a = D.ankety.filter(function (x) { return x.id === h[0]; })[0], i = +h[1];
      var uz = D.hlasy.some(function (x) { return x.anketa === a.id && x.user_id === user.id && x.moznost === i; });
      var krok = uz ? sb.from('hlasy').delete().eq('anketa', a.id).eq('user_id', user.id).eq('moznost', i)
        : (a.vice ? Promise.resolve({}) : sb.from('hlasy').delete().eq('anketa', a.id).eq('user_id', user.id)).then(ok).then(function () {
          return sb.from('hlasy').insert({ anketa: a.id, user_id: user.id, moznost: i });
        });
      krok.then(ok).then(function () { hlaska('Hlas uložen ✓'); return obnov(); }).catch(chyba);
      return;
    }
    if (d.smazatAnketu) {
      if (!confirm('Opravdu smazat anketu i se všemi hlasy?')) return;
      sb.from('ankety').delete().eq('id', d.smazatAnketu).then(ok).then(function () { hlaska('Anketa smazána'); return obnov(); }).catch(chyba);
      return;
    }
    if (d.zrusit || d.obnovit) {
      var tid = d.zrusit || d.obnovit, zmena = { zruseno: !!d.zrusit };
      if (d.zrusit) { var pozn = prompt('Důvod zrušení (uvidí členové, nepovinné):', ''); if (pozn === null) return; zmena.pozn = pozn || null; }
      sb.from('treninky').update(zmena).eq('id', tid).then(ok)
        .then(function () { hlaska(d.zrusit ? 'Trénink zrušen' : 'Trénink obnoven'); return obnov(); }).catch(chyba);
      return;
    }
    if ('zahoditClenove' in d) { vykresli(); hlaska('Změny zahozeny'); return; }
    if ('ulozitClenove' in d) {
      var zmeny = zmenyClenu(); if (!zmeny.length) return;
      b.disabled = true;
      var krok = Promise.resolve(), chyby = [];
      zmeny.forEach(function (z) {
        krok = krok.then(function () {
          var q = z.typ === 'role' ? sb.from('clenove').update({ role: z.role }).eq('user_id', z.uid)
            : z.uid ? sb.from('kapitani').upsert({ tym: z.tym, user_id: z.uid }, { onConflict: 'tym' }) : sb.from('kapitani').delete().eq('tym', z.tym);
          return q.then(ok).catch(function (err) {
            var c = z.typ === 'role' ? clen(z.uid) : null;
            chyby.push((c ? jmenoHezky(c.jmeno) : 'Kapitán ' + z.tym) + ': ' + ((err && err.message) || err));
          });
        });
      });
      krok.then(function () {
        hlaska(chyby.length ? 'Některé změny se neuložily' : 'Uloženo ✓ (' + zmeny.length + ')');
        if (chyby.length) alert('Nepovedlo se uložit:\n' + chyby.join('\n'));
        return obnov();
      });
      return;
    }
    if (d.mesic) { ui.mesic = d.mesic; vykresli(); return; }
    if ('novyTrenink' in d || d.novyDen) {
      ui.novyTrenink = true; ui.novyDatum = d.novyDen || null; vykresli();
      var nf = document.getElementById('novy-trenink'); if (nf) { aktualizujNovyTrenink(nf); nf.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      return;
    }
    if ('novyZavrit' in d) { ui.novyTrenink = false; ui.novyDatum = null; vykresli(); return; }
    if ('vsechnyTreninky' in d) { ui.vsechnyTreninky = true; vykresli(); return; }
    if (d.smazatTrenink || d.smazatSerii) {
      var tr = D.treninky.filter(function (x) { return x.id === (d.smazatTrenink || d.smazatSerii); })[0];
      var q = sb.from('treninky').delete();
      if (d.smazatSerii) { if (!confirm('Smazat tento trénink i všechny další v sérii (od ' + hezkyDen(tr.datum) + ')?')) return; q = q.eq('serie', tr.serie).gte('datum', tr.datum); }
      else { if (!confirm('Smazat trénink ' + hezkyDen(tr.datum) + '?')) return; q = q.eq('id', tr.id); }
      q.then(ok).then(function () { hlaska('Smazáno'); ui.detail = null; ui.pohled = 'treninky'; return obnov(); }).catch(chyba);
      return;
    }
    if (d.zpetTermin) {
      sb.from('zapasy_zmeny').delete().eq('udalost', d.zpetTermin).then(ok).then(function () { hlaska('Vrácen původní termín'); return obnov(); }).catch(chyba);
      return;
    }
    if (d.pripomenout) {
      u = udalost(d.pripomenout); var o = odpovedi(u);
      var kdo = pozvani(u).filter(function (x) { return !x.uid || !o[x.uid]; }).map(function (x) { return jmenoHezky(x.jmeno); });
      sdilet((u.druh === 'trenink' ? '💪 Trénink ' : '🏓 Zápas ' + u.tym + ' ') + hezkyDen(u.datum) + ' ' + u.cas +
        (u.druh === 'zapas' ? ' (' + u.souper + ')' : '') + ' — ještě neodpověděli: ' + kdo.join(', ') + '. Odpovězte tady: ' + location.origin + location.pathname);
      return;
    }
    if (d.waZapas) {
      u = udalost(d.waZapas); var s = D.sestavy[u.id];
      var hraci = s && s.potvrzena ? ' Sestava: ' + s.hraci.map(function (x) { var c = clen(x); return c ? jmenoHezky(c.jmeno) : '?'; }).join(', ') + '.' : ' Potvrďte, jestli můžete hrát.';
      sdilet('🏓 Zápas ' + u.tym + ' ' + hezkyDen(u.datum) + ' ' + u.cas + ' (' + u.souper + ', ' + (u.doma ? 'doma' : 'venku') + ').' + hraci + ' ' + location.origin + location.pathname);
      return;
    }
    if (d.waAnketa) {
      var an = D.ankety.filter(function (x) { return x.id === d.waAnketa; })[0];
      sdilet('📊 Anketa: ' + an.otazka + ' — hlasujte tady: ' + location.origin + location.pathname);
      return;
    }
    // --- Členové ---
    if ('kopirovat' in d) {
      var el = document.getElementById('odkaz-pozvanky'); el.select();
      (navigator.clipboard ? navigator.clipboard.writeText(el.value) : Promise.reject()).then(function () { hlaska('Odkaz zkopírován'); }, function () { document.execCommand('copy'); hlaska('Odkaz zkopírován'); });
      return;
    }
    if ('waPozvanka' in d) { sdilet('Registrace do Interní TTC Bystřice (ankety na zápasy a tréninky): ' + odkazPozvanky()); return; }
    if ('novaPozvanka' in d) {
      if (!confirm('Vytvořit nový registrační odkaz? Starý přestane fungovat (kdo už je zaregistrovaný, tomu se nic nestane).')) return;
      var bajty = new Uint8Array(9); crypto.getRandomValues(bajty);
      var kod = Array.prototype.map.call(bajty, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      sb.from('nastaveni').upsert({ klic: 'pozvanka', hodnota: kod }, { onConflict: 'klic' }).then(ok).then(function () { hlaska('Nový odkaz vytvořen'); return obnov(); }).catch(chyba);
      return;
    }
    if (d.schvalit) {
      sb.from('clenove').update({ schvaleno: true }).eq('user_id', d.schvalit).then(ok).then(function () { hlaska('Schváleno ✓'); return obnov(); }).catch(chyba);
      return;
    }
    if (d.odebrat) {
      var c = clen(d.odebrat), kdo = c ? jmenoHezky(c.jmeno) : 'člena', zamitnout = 'zamitnout' in d;
      potvrdit(zamitnout ? 'Zamítnout registraci?' : 'Odebrat člena z Interní?',
        zamitnout ? '<b>' + esc(kdo) + '</b> se do Interní nedostane. Pokud to byl omyl, může se zaregistrovat znovu přes odkaz.'
          : '<b>' + esc(kdo) + '</b> přijde o přístup do Interní. Smažou se i jeho odpovědi na zápasy a tréninky a hlasy v anketách. Vrátit se může jen novou registrací.',
        zamitnout ? 'Zamítnout' : 'Odebrat').then(function (ano) {
        if (!ano) return;
        sb.from('clenove').delete().eq('user_id', d.odebrat).then(ok).then(function () { hlaska(zamitnout ? 'Registrace zamítnuta' : 'Člen odebrán'); return obnov(); }).catch(chyba);
      });
      return;
    }
    if ('syncSoupisky' in d) {
      var radky = [];
      D.hraci.forEach(function (x) { (x.tymy || []).forEach(function (t) { radky.push({ hrac_id: x.id, tym: t, jmeno: x.jmeno }); }); });
      var klice = {}; radky.forEach(function (r) { klice[r.hrac_id + '|' + r.tym] = true; });
      var pryc = D.soupisky.filter(function (s) { return !klice[s.hrac_id + '|' + s.tym]; });
      sb.from('soupisky').upsert(radky, { onConflict: 'hrac_id,tym' }).then(ok).then(function () {
        return Promise.all(pryc.map(function (s) { return sb.from('soupisky').delete().eq('hrac_id', s.hrac_id).eq('tym', s.tym).then(ok); }));
      }).then(function () { hlaska('Soupisky aktualizovány'); return obnov(); }).catch(chyba);
    }
  });

  // potvrzovací okno ve vzhledu webu (místo prohlížečového confirm); vrací Promise<true/false>
  function potvrdit(nadpis, text, tlacitko) {
    return new Promise(function (hotovo) {
      var o = document.createElement('div');
      o.className = 'cl-modal';
      o.innerHTML = '<div class="cl-modal__okno" role="dialog" aria-modal="true" aria-labelledby="cl-modal-nadpis">' +
        '<p class="cl-nadpis" id="cl-modal-nadpis">' + esc(nadpis) + '</p><p class="cl-pod">' + text + '</p>' +
        '<div class="cl-akce" style="justify-content:flex-end"><button type="button" class="btn btn--sm btn--ghost" data-m="0">Zrušit</button>' +
        '<button type="button" class="btn btn--sm btn--nebezpeci-plne" data-m="1">' + esc(tlacitko) + '</button></div></div>';
      function konec(v) { document.removeEventListener('keydown', klavesa); o.remove(); hotovo(v); }
      function klavesa(e) { if (e.key === 'Escape') konec(false); }
      o.addEventListener('click', function (e) {
        var b = e.target.closest('[data-m]');
        if (b) konec(b.getAttribute('data-m') === '1'); else if (e.target === o) konec(false);
      });
      document.addEventListener('keydown', klavesa);
      document.body.appendChild(o);
      o.querySelector('[data-m="0"]').focus();
    });
  }
  function sdilet(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); }

  // ---------- události: změny a formuláře ----------
  $app.addEventListener('input', function (e) {
    if (e.target.form && e.target.form.id === 'novy-trenink') aktualizujNovyTrenink(e.target.form);
  });
  $app.addEventListener('change', function (e) {
    var t = e.target, d = t.dataset || {};
    if (t.form && t.form.id === 'novy-trenink') { aktualizujNovyTrenink(t.form); return; }
    if (t.name === 'hrac' && t.tagName === 'SELECT') {   // „Nejsem v seznamu“ → pole na jméno
      var f = t.form, l = f && f.querySelector('.cl-jine-jmeno'), jine = t.value === '-';
      if (l) { l.hidden = !jine; f.jmeno.required = jine; }
      return;
    }
    if (d.kapitan || d.roleClena) { ukazListuUlozeni(); return; }
  });

  $app.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, r;
    if (f.id === 'login') {
      msg('Přihlašuji…', true);
      sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.heslo.value }).then(function (res) {
        if (res.error) throw res.error;
        user = res.data.user; return start();
      }).catch(function (err) {
        var m = (err && err.message) || String(err);
        msg(/Invalid login/i.test(m) ? 'Špatný e-mail nebo heslo.' : /not confirmed/i.test(m) ? 'Nejdřív potvrďte e-mail (odkaz v e-mailu od nás).' : 'Chyba: ' + m);
      });
      return;
    }
    if (f.id === 'registrace') {
      r = hracZFormulare(f);
      if (!r.jmeno) return msg('Vyberte své jméno, případně ho napište.');
      if (f.heslo.value !== f.heslo2.value) return msg('Hesla se neshodují.');
      msg('Vytvářím účet…', true);
      ls(KLIC_REGISTRACE, JSON.stringify(r));
      sb.auth.signUp({ email: f.email.value.trim(), password: f.heslo.value, options: { emailRedirectTo: location.origin + location.pathname } }).then(function (res) {
        if (res.error) throw res.error;
        if (!res.data.session) {   // Supabase chce potvrzení e-mailem
          $app.innerHTML = '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Potvrďte e-mail</h1><p class="cl-pod">Poslali jsme vám e-mail. Klikněte v něm na odkaz — registrace se tím dokončí.</p></div>';
          return;
        }
        user = res.data.user;
        return registrovat(pozvanka, r).then(function () { ls(KLIC_REGISTRACE, null); return start(); });
      }).catch(function (err) {
        var m = (err && err.message) || String(err);
        msg(/already registered/i.test(m) ? 'Tento e-mail už účet má — přihlaste se.' : /disabled/i.test(m) ? 'Registrace jsou v Supabase vypnuté — dejte vědět správci.' : m);
      });
      return;
    }
    if (f.id === 'dokoncit' || f.id === 'propojit') {
      r = hracZFormulare(f);
      if (!r.jmeno) return hlaska('Vyberte své jméno, případně ho napište.');
      registrovat(f.id === 'dokoncit' ? pozvanka : null, r).then(function () { hlaska('Uloženo ✓'); return start(); })
        .catch(function (err) { msg((err && err.message) || String(err)); chyba(err); });
      return;
    }
    if (f.id === 'profil-jmeno') {
      r = hracZFormulare(f);
      if (!r.jmeno) return msgV('msg-jmeno', 'Vyber své jméno, případně ho napiš.');
      registrovat(null, r).then(function () { hlaska('Uloženo ✓'); return start(); })
        .catch(function (err) { msgV('msg-jmeno', (err && err.message) || String(err)); });
      return;
    }
    if (f.id === 'profil-foto') {
      var soubor = f.foto.files[0]; if (!soubor) return;
      var cesta = user.id + '/' + Date.now() + '.jpg', stara = ja.foto;
      msgV('msg-foto', 'Nahrávám…', true);
      ctverec(soubor).then(function (blob) {
        return sb.storage.from('profily').upload(cesta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      }).then(ok).then(function () { return sb.rpc('nastavit_profilovku', { p_cesta: cesta }).then(ok); })
        .then(function () { if (stara) sb.storage.from('profily').remove([stara]); hlaska('Fotka uložena ✓'); return start(); })
        .catch(function (err) {
          var m = (err && err.message) || String(err);
          msgV('msg-foto', /bucket|nastavit_profilovku|not found/i.test(m) ? 'Profilovky ještě nejsou zapnuté — správce webu musí spustit migraci 07.' : 'Nepovedlo se: ' + m);
        });
      return;
    }
    if (f.id === 'profil-email') {
      var novy = f.email.value.trim();
      if (novy === user.email) return msgV('msg-email', 'To je tvůj současný e-mail.');
      msgV('msg-email', 'Ukládám…', true);
      sb.auth.updateUser({ email: novy }).then(ok).then(function (res) {
        var u = res.data && res.data.user;
        if (u && u.email === novy) { user = u; msgV('msg-email', 'E-mail změněn ✓ Příště se přihlašuj adresou ' + novy + '.', true); }
        else msgV('msg-email', 'Poslali jsme potvrzovací e-mail — změna platí po kliknutí na odkaz v něm.', true);
      }).catch(function (err) {
        var m = (err && err.message) || String(err);
        msgV('msg-email', /already/i.test(m) ? 'Tento e-mail už používá jiný účet.' : /rate limit/i.test(m) ? 'Teď se nedá poslat e-mail, zkus to za hodinu.' : 'Nepovedlo se: ' + m);
      });
      return;
    }
    if (f.id === 'profil-heslo') {
      if (f.heslo1.value !== f.heslo2.value) return msgV('msg-heslo', 'Hesla se neshodují.');
      sb.auth.updateUser({ password: f.heslo1.value }).then(ok).then(function () { f.reset(); msgV('msg-heslo', 'Heslo změněno ✓', true); })
        .catch(function (err) {
          var m = (err && err.message) || String(err);
          msgV('msg-heslo', /different|same/i.test(m) ? 'Nové heslo musí být jiné než současné.' : 'Nepovedlo se: ' + m);
        });
      return;
    }
    if (f.id === 'nove-heslo') {
      if (f.heslo.value !== f.heslo2.value) { msg('Hesla se neshodují.'); return; }
      var email = f.email.value;
      // po změně hesla odhlásit a ukázat přihlášení — člověk se přihlásí novým heslem
      sb.auth.updateUser({ password: f.heslo.value }).then(ok).then(function () { return sb.auth.signOut(); }).then(function () {
        obnovaHesla = false; window.ttcObnovaHotova(); user = ja = D = null;
        obrazovkaPrihlaseni();
        var p = $app.querySelector('#login [name=email]'); if (p) p.value = email;
        msg('Heslo změněno ✓ Přihlaste se novým heslem.', true);
      }).catch(function (err) {
        var m = (err && err.message) || String(err);
        if (/different from the old/i.test(m)) m = 'nové heslo musí být jiné než staré';
        msg('Nepovedlo se: ' + m);
      });
      return;
    }
    if (f.id === 'prelozit') {
      var u = udalost(ui.detail);
      sb.from('zapasy_zmeny').upsert({ udalost: u.id, tym: u.tym, datum: f.datum.value, cas: f.cas.value, duvod: f.duvod.value.trim() || null,
        zmeneno: new Date().toISOString() }, { onConflict: 'udalost' }).then(ok).then(function () {
        var s = D.sestavy[u.id];
        return s && s.potvrzena ? sb.from('sestavy').update({ potvrzena: false }).eq('udalost', u.id).then(ok) : null;
      }).then(function () {
        hlaska('Zápas přeložen'); return obnov();
      }).then(function () {
        if (confirm('Dát hráčům vědět ve WhatsAppu?')) {
          var x = udalost(ui.detail);
          sdilet('🏓 Zápas ' + x.tym + ' (' + x.souper + ') je PŘELOŽEN na ' + hezkyDen(x.datum) + ' ' + x.cas + (x.duvod ? ' — ' + x.duvod : '') + '. Potvrďte znovu, jestli můžete: ' + location.origin + location.pathname);
        }
      }).catch(chyba);
      return;
    }
    if (f.id === 'sestava') {
      var uu = udalost(ui.detail);
      var vybrani = Array.prototype.filter.call(f.querySelectorAll('[name=hrac]'), function (x) { return x.checked; }).map(function (x) { return x.value; });
      if (!vybrani.length) return hlaska('Vyberte hráče do sestavy');
      sb.from('sestavy').upsert({ udalost: uu.id, tym: uu.tym, hraci: vybrani, potvrzena: true, zmeneno: new Date().toISOString() }, { onConflict: 'udalost' })
        .then(ok).then(function () { hlaska('Sestava potvrzena ✓'); return obnov(); }).catch(chyba);
      return;
    }
    if (f.id === 'novy-trenink') {
      var terminy = terminyZFormulare(f);
      if (!terminy.length) return hlaska('Vyber datum');
      var serie = terminy.length > 1 ? (window.crypto && crypto.randomUUID ? crypto.randomUUID() : null) : null;
      var radky = terminy.map(function (dt) {
        return { datum: dt, cas_od: f.od.value, cas_do: f.dok.value || null, misto: f.misto.value.trim() || null, pozn: f.pozn.value.trim() || null, serie: serie };
      });
      sb.from('treninky').insert(radky).then(ok).then(function () {
        hlaska(radky.length > 1 ? 'Vytvořeno ' + radky.length + ' tréninků' : 'Trénink vytvořen');
        ui.novyTrenink = false; ui.novyDatum = null; ui.mesic = terminy[0].slice(0, 7); return obnov();
      }).catch(function (err) { /treninky|schema cache/i.test(String(err && err.message)) ? hlaska('Chybí migrace 08 v Supabase') : chyba(err); });
      return;
    }
    if (f.id === 'upravit-trenink') {
      var uu = udalost(ui.detail);
      sb.from('treninky').update({ datum: f.datum.value, cas_od: f.od.value, cas_do: f.dok.value || null, misto: f.misto.value.trim() || null, pozn: f.pozn.value.trim() || null })
        .eq('id', uu.tid).then(ok).then(function () { hlaska('Trénink upraven'); ui.detail = 't:' + uu.tid; return obnov(); }).catch(chyba);
      return;
    }
    if (f.id === 'nova-anketa') {
      var moz = f.moznosti.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (moz.length < 2 || moz.length > 8) return hlaska('Zadejte 2 až 8 možností (každou na nový řádek)');
      sb.from('ankety').insert({ otazka: f.otazka.value.trim(), moznosti: moz, vice: f.vice.checked, tym: f.pro.value || null,
        uzavre: f.uzavre.value ? new Date(f.uzavre.value + 'T23:59:00').toISOString() : null, autor: user.id })
        .then(ok).then(function () { hlaska('Anketa zveřejněna'); return obnov(); }).catch(chyba);
      return;
    }
  });

  // ---------- obnova na pozadí ----------
  // Každých OBNOVA_S sekund (a po návratu na kartu) se data načtou znovu. Stránka se překreslí,
  // jen když se něco změnilo, a nikdy, když člověk zrovna něco vyplňuje nebo má rozbalený seznam.
  var OBNOVA_S = 30;
  function otiskDat() {
    return D ? JSON.stringify([D.clenove, D.kapitani, D.odpovedi, D.zmeny, D.sestavy, D.treninkyZmeny, D.nastaveni, D.ankety, D.hlasy, D.soupisky]) : '';
  }
  function rozdelanaPrace() {
    var a = document.activeElement;
    if (a && $app.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    if ($app.querySelector('details[open]') || $app.querySelector('#novy-trenink')) return true;
    var bar = document.getElementById('ulozit-clenove'); if (bar && !bar.hidden) return true;   // neuložené role / kapitáni
    return Array.prototype.some.call($app.querySelectorAll('input[type=text], input[type=date], textarea'), function (x) { return x.value && x.value !== x.defaultValue; });
  }
  function obnovaNaPozadi() {
    if (document.hidden || !user || obnovaHesla) return;
    if (ja && !ja.schvaleno) return start();                 // čeká na schválení → samo se odemkne
    if (!ja || !D || !D.ankety || rozdelanaPrace()) return;
    var pred = otiskDat(), y = window.scrollY;
    nactiData().then(function () {
      var po = otiskDat();
      if (po !== pred && !rozdelanaPrace()) { vykresli(); window.scrollTo(0, y); }
    }).catch(function () { /* bez připojení to zkusíme příště */ });
  }
  setInterval(obnovaNaPozadi, OBNOVA_S * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) obnovaNaPozadi(); });

  // Profil se otevírá z hlavičky odkazem interni.html#profil
  function hashPohled() {
    if (location.hash === '#profil' && REZIM === 'interni') { ui.pohled = 'profil'; ui.detail = null; return true; }
    return false;
  }
  hashPohled();
  window.addEventListener('hashchange', function () { if (hashPohled() && ja && ja.schvaleno && D) { vykresli(); window.scrollTo(0, 0); } });

  // ---------- start ----------
  // odkaz z e-mailu (nové heslo), který už neplatí: Supabase vrátí #error=…&error_code=otp_expired
  var chybaOdkazu = '';
  if (/error_code=|error=access_denied/.test(location.hash)) {
    chybaOdkazu = /otp_expired|expired/i.test(location.hash)
      ? 'Odkaz z e-mailu už neplatí (vypršel nebo už byl použit). Napište e-mail a klikněte znovu na „Zapomenuté heslo?“ — platí vždy jen nejnovější e-mail.'
      : 'Odkaz z e-mailu nefunguje. Zkuste znovu „Zapomenuté heslo?“.';
    history.replaceState(null, '', location.pathname + location.search);
  }
  sb.auth.onAuthStateChange(function (ev, session) {
    if (ev === 'PASSWORD_RECOVERY') { obnovaHesla = true; user = session && session.user; obrazovkaNoveHeslo(); }
  });
  if (REZIM === 'sprava') {   // na Správě: přihlášení řeší js/sprava.js, tady jen počkat na něj
    sb.auth.onAuthStateChange(function (ev, session) {
      if (ev === 'SIGNED_IN' && session && (!user || user.id !== session.user.id)) { user = session.user; start(); }
    });
  }
  sb.auth.getSession().then(function (res) {
    var s = res.data && res.data.session;
    if (s) { user = s.user; return start(); }
    if (REZIM === 'sprava') return;
    if (pozvanka && !chybaOdkazu) return json('data/hraci/index.json').then(function (h) { D = { hraci: h, clenove: [] }; obrazovkaRegistrace(); });
    obrazovkaPrihlaseni(chybaOdkazu);
  });
})();
