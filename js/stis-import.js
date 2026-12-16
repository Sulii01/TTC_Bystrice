// TTC Bystřice — nahrávání stránek ze STIS (stis-import.html).
//
// STIS od 11/2026 nedovoluje automatické stahování. Admin/editor si proto stránku STIS
// otevře ve svém prohlížeči a klikne na záložku „Poslat na web TTC“ (bookmarklet níže).
// Ta načte zdrojový kód právě otevřené stránky, otevře tohle okno a pošle mu ho
// (window.postMessage). Okno ho uloží do Supabase (tabulka stis_stranky) a automatická
// aktualizace webu (GitHub Actions, hned po nahrání) si ho zpracuje.
// Tlačítkem „Poslat i všechny ostatní potřebné stránky“ pak okno požádá kartu STIS, ať
// postupně (jedna stránka za 3 s) načte i ostatní stránky ze seznamu a pošle je sem.
(function () {
  var cfg = window.TTC_SUPABASE;
  var STIS = 'https://stis.ping-pong.cz';
  var $ = function (id) { return document.getElementById(id); };
  if (!window.supabase || !cfg) {
    $('nacitani').textContent = 'Stránku se nepodařilo načíst (chybí připojení k internetu?). Zkuste ji obnovit.';
    return;
  }

  // stejné zabezpečení přihlášení jako v administraci (js/admin.js)
  var NECINNOST_MIN = 30, KLIC_AKTIVITA = 'ttc-admin-posledni-aktivita';
  var sb = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { storage: window.sessionStorage, persistSession: true, autoRefreshToken: true }
  });
  var ja = null, cekajici = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function aktivita() { try { sessionStorage.setItem(KLIC_AKTIVITA, String(Date.now())); } catch (e) {} }
  function vyprselo() {
    var t = 0; try { t = parseInt(sessionStorage.getItem(KLIC_AKTIVITA) || '0', 10); } catch (e) {}
    return Date.now() - t > NECINNOST_MIN * 60000;
  }
  ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'].forEach(function (u) {
    document.addEventListener(u, function () { if (ja) aktivita(); }, { passive: true });
  });
  setInterval(function () { if (ja && vyprselo()) odhlasit('Odhlášeno po ' + NECINNOST_MIN + ' minutách nečinnosti.'); }, 30000);

  function ukaz(prihlasen) {
    $('nacitani').hidden = true;
    $('prihlaseni').hidden = prihlasen;
    $('panel').hidden = !prihlasen;
  }
  function odhlasit(zprava) {
    return sb.auth.signOut({ scope: 'local' }).then(function () {
      ja = null; ukaz(false); $('login-msg').textContent = zprava || '';
    });
  }

  // ---------- klíč stránky (musí odpovídat klic_stranky() v aktualizovat_data.py) ----------
  function klicStranky(cesta) {
    cesta = String(cesta || '').split('?')[0];
    var pravidla = [
      [/^\/tabulka\/.*\/soutez-(\d+)/, 'tabulka/$1', 'Tabulka soutěže'],
      [/^\/los-vse\/.*\/soutez-(\d+)\/druzstvo-(\d+)/, 'los/$1/$2', 'Rozpis a výsledky družstva'],
      [/^\/soupisky\/.*\/soutez-(\d+)/, 'soupiska/$1', 'Soupiska'],
      [/^\/hrac-(\d+)/, 'hrac/$1', 'Stránka hráče'],
      [/^\/zapis\/.*\/utkani-(\d+)/, 'zapis/$1', 'Zápis o utkání'],
      [/^\/oddil-(\d+)/, 'oddil/$1', 'Stránka oddílu (seznam hráčů)'],
      [/^\/adresar\/.*\/soutez-(\d+)/, 'adresar/$1', 'Adresář soutěže (kontakty, herny)']
    ];
    for (var i = 0; i < pravidla.length; i++) {
      var m = pravidla[i][0].exec(cesta);
      if (m) return { klic: pravidla[i][1].replace('$1', m[1]).replace('$2', m[2] || ''), druh: pravidla[i][2] };
    }
    return null;
  }

  // ---------- přijetí stránky z bookmarkletu ----------
  function zobrazPrijato(html, ok) {
    var el = $('prijato');
    el.hidden = false;
    el.className = 'card stis-prijato' + (ok === true ? ' is-ok' : ok === false ? ' is-chyba' : '');
    el.innerHTML = html;
  }

  function ulozStranku(d) {
    var k = klicStranky(d.cesta);
    return sb.from('stis_stranky').upsert({
      klic: k.klic, cesta: d.cesta, obsah: d.data, velikost: d.velikost, ulozeno: new Date().toISOString()
    }, { onConflict: 'klic' }).select('klic').then(function (res) {
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error('permission denied');
      return k;
    });
  }
  function chybaUlozeni(err) {
    var m = (err && err.message) || String(err);
    return /row-level|permission/i.test(m) ? 'na to nemáte oprávnění.' : m;
  }

  function ulozCekajici() {
    if (!cekajici || !ja) return;
    var d = cekajici; cekajici = null;
    var k = klicStranky(d.cesta);
    zobrazPrijato('<strong>' + esc(k.druh) + '</strong> — ukládám…');
    ulozStranku(d).then(function () {
      zobrazPrijato('✓ Uloženo: <strong>' + esc(k.druh) + '</strong>. Na webu se projeví za 2–3 minuty.' +
        '<br><span class="admin__muted">Okno můžete zavřít, nebo nechat otevřené pro další stránky.</span>' +
        (umiHromadne ? '<div id="hromadne"></div>' : '<p class="admin__muted">Tip: přetáhněte si do záložek novou verzi tlačítka ' +
          '„⇪ Poslat na web TTC“ (níže v návodu) — umí poslat všechny potřebné stránky najednou.</p>'), true);
      nactiSeznam();
    }).catch(function (err) {
      zobrazPrijato('Stránku se nepodařilo uložit: ' + esc(chybaUlozeni(err)), false);
    });
  }

  // okno STIS, které nás otevřelo (nová verze záložky umí na požádání poslat i další stránky)
  var stisOkno = null, umiHromadne = false, cekaNa = null;

  window.addEventListener('message', function (e) {
    if (e.origin !== STIS || !e.data || typeof e.data !== 'object') return;
    // odpověď na požadavek hromadného nahrávání
    if (cekaNa && e.data.id === cekaNa.id) { var c = cekaNa; cekaNa = null; return c.hotovo(e.data); }
    if (e.data.id) return;
    stisOkno = e.source;
    umiHromadne = e.data.verze >= 2;
    if (e.data.typ === 'ttc-stis-chyba') {
      return zobrazPrijato('Stránku STIS se nepodařilo načíst: ' + esc(e.data.zprava) + '. Obnovte stránku STIS a zkuste to znovu.', false);
    }
    if (e.data.typ !== 'ttc-stis' || typeof e.data.data !== 'string') return;
    var k = klicStranky(e.data.cesta);
    if (!k) {
      return zobrazPrijato('Tahle stránka STIS (' + esc(e.data.cesta) + ') se na webu nepoužívá. ' +
        'Pošlete tabulku, rozpis, soupisku, zápis nebo stránku hráče — odkazy jsou v seznamu níže.', false);
    }
    if (!(e.data.velikost > 2000)) {
      return zobrazPrijato('STIS vrátil prázdnou stránku. Počkejte, až se stránka STIS úplně načte (případně ji obnovte), a klikněte na tlačítko znovu.', false);
    }
    cekajici = { cesta: e.data.cesta, data: e.data.data, velikost: e.data.velikost };
    if (ja) ulozCekajici();
    else zobrazPrijato('Přijato: <strong>' + esc(k.druh) + '</strong>. Přihlaste se níže — stránka se pak uloží sama.');
  });
  // dát vědět oknu STIS, že jsme připravení přijmout stránku
  if (window.opener) { try { window.opener.postMessage('ttc-stis-pripraveno', STIS); } catch (e) {} }

  // ---------- přihlášení ----------
  function poPrihlaseni(user) {
    return sb.from('role_uzivatelu').select('role, jmeno').eq('user_id', user.id).maybeSingle().then(function (res) {
      if (res.error) throw res.error;
      if (!res.data) return odhlasit('Tento účet nemá přidělenou roli. Požádejte správce webu o přístup.');
      ja = { id: user.id, jmeno: res.data.jmeno || user.email };
      $('kdo').textContent = ja.jmeno;
      ukaz(true);
      nactiSeznam();
      ulozCekajici();
    });
  }
  sb.auth.getSession().then(function (res) {
    var s = res.data && res.data.session;
    if (s && vyprselo()) return odhlasit('Odhlášeno po ' + NECINNOST_MIN + ' minutách nečinnosti. Přihlaste se znovu.');
    if (s) poPrihlaseni(s.user).catch(function () { ukaz(false); });
    else ukaz(false);
  });
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    $('login-msg').textContent = 'Přihlašuji…';
    sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.heslo.value }).then(function (res) {
      if (res.error) throw res.error;
      f.heslo.value = ''; $('login-msg').textContent = ''; aktivita();
      return poPrihlaseni(res.data.user);
    }).catch(function (err) {
      var m = (err && err.message) || String(err);
      $('login-msg').textContent = /Invalid login/i.test(m) ? 'Špatný e-mail nebo heslo.' : 'Chyba: ' + m;
    });
  });
  $('btn-odhlasit').addEventListener('click', function () { odhlasit(''); });

  // ---------- seznam stránek a jejich stav ----------
  function stari(iso) {
    if (!iso) return null;
    return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  }
  function stav(dni, hotovo) {
    if (dni === null) return hotovo ? '<span class="stis-stav stis-stav--ok">na webu</span>' : '<span class="stis-stav stis-stav--chybi">nenahráno</span>';
    var t = dni === 0 ? 'dnes' : dni === 1 ? 'včera' : 'před ' + dni + ' dny';
    return '<span class="stis-stav ' + (dni > 7 ? 'stis-stav--stare' : 'stis-stav--ok') + '">' + t + '</span>';
  }
  var AKTUALNI_DNI = 4;     // stránky nahrané před méně než 4 dny se v seznamu neukazují
  var zobrazitVse = false;
  var filtrDruh = '', filtrTym = '';   // filtr nad seznamem (druh stránky, tým)
  try {
    filtrDruh = sessionStorage.getItem('stis-filtr-druh') || '';
    filtrTym = sessionStorage.getItem('stis-filtr-tym') || '';
  } catch (e) { /* bez úložiště se filtr jen nepamatuje */ }
  var SKUPINY = [
    ['povinne', 'Každý týden', 'Rozpisy a tabulky všech družstev — z nich jsou výsledky, nejbližší zápasy a tabulky na webu.'],
    ['zapisy', 'Zápisy o utkání', 'Stačí jednou po odehrání zápasu. Nahoře jsou nejnovější.'],
    ['obcas', 'Soupisky a oddíl', 'Jen když se soupiska nebo seznam hráčů oddílu změní.'],
    ['hraci', 'Stránky hráčů', 'Graf STR a historie hráče — stačí jednou za čas.']
  ];
  var data = null;          // {potreba, kdy, tymyHracu} — načteno jednou, filtr jen překresluje
  var otevreno = {};        // stránky, které už uživatel v této návštěvě otevřel na STIS

  function nactiSeznam() {
    Promise.all([
      fetch('data/stis-potreba.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
      sb.from('stis_stranky').select('klic, ulozeno'),
      fetch('data/hraci/index.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })
    ]).then(function (v) {
      var res = v[1];
      if (res.error) throw res.error;
      var kdy = {}, tymyHracu = {};
      res.data.forEach(function (r) { kdy[r.klic] = r.ulozeno; });
      (v[2] || []).forEach(function (h) { tymyHracu['hrac/' + h.id] = h.tymy || []; });
      data = { potreba: v[0] || [], kdy: kdy, tymyHracu: tymyHracu };
      vykresli();
    }).catch(function (err) {
      $('seznam').innerHTML = '<p class="admin__msg">Seznam se nepodařilo načíst: ' + esc((err && err.message) || err) + '</p>';
    });
  }

  // Týmy, ke kterým stránka patří (z popisu „Tým A — …“, u hráčů ze soupisek). Prázdné = oddíl apod.
  function tymyPolozky(p) {
    var m = /^Tým ([A-D])\b/.exec(p.popis || '');
    if (m) return [m[1]];
    return data.tymyHracu[p.klic] || [];
  }

  // Ukázat jen to, co je potřeba nahrát: nikdy nenahrané a nahrané před AKTUALNI_DNI a více dny.
  // Zápisy, které jsou na webu z dřívějška (odehraný zápis se nemění), se neukazují.
  function potreba_nahrat(p) {
    var dni = stari(data.kdy[p.klic]);
    if (dni === null) return !p.hotovo;
    return dni >= AKTUALNI_DNI;
  }

  function vykresli() {
    var kdy = data.kdy;
    function podleTymu(p) { return !filtrTym || tymyPolozky(p).indexOf(filtrTym) >= 0; }
    var viditelne = data.potreba.filter(function (p) { return podleTymu(p) && (zobrazitVse || potreba_nahrat(p)); });
    var skryto = data.potreba.filter(function (p) { return podleTymu(p) && !potreba_nahrat(p); }).length;

    // --- lišta filtru ---
    var pocet = function (druh) { return viditelne.filter(function (p) { return !druh || p.skupina === druh; }).length; };
    var cip = function (attr, hodnota, aktivni, text) {
      return '<button type="button" class="album-nav__rok' + (aktivni ? ' is-active' : '') + '" ' + attr + '="' + hodnota + '">' + text + '</button>';
    };
    $('stis-filtr').innerHTML =
      '<div class="album-nav">' + cip('data-druh', '', !filtrDruh, 'Vše <span class="stis-pocet">' + pocet('') + '</span>') +
        SKUPINY.map(function (g) {
          return cip('data-druh', g[0], filtrDruh === g[0], g[1] + ' <span class="stis-pocet">' + pocet(g[0]) + '</span>');
        }).join('') + '</div>' +
      '<div class="album-nav">' + cip('data-tym', '', !filtrTym, 'Všechny týmy') +
        ['A', 'B', 'C', 'D'].map(function (t) { return cip('data-tym', t, filtrTym === t, 'Tým ' + t); }).join('') +
        '<label class="admin__check stis-filtr__vse"><input type="checkbox" id="prepnout-vse"' + (zobrazitVse ? ' checked' : '') + '> ' +
        'Zobrazit i aktuální' + (skryto ? ' (' + skryto + ')' : '') + '</label></div>';
    $('stis-filtr').hidden = false;
    var hl = document.querySelector('header.site');   // pod průhlednou hlavičkou, která se také drží nahoře
    $('stis-filtr').style.top = (hl ? hl.offsetHeight : 0) + 'px';

    // --- seznam ---
    var html = SKUPINY.filter(function (g) { return !filtrDruh || filtrDruh === g[0]; }).map(function (g) {
      var vsechny = data.potreba.filter(function (p) { return p.skupina === g[0] && podleTymu(p); });
      if (!vsechny.length) return '';
      var polozky = viditelne.filter(function (p) { return p.skupina === g[0]; });
      if (g[0] === 'zapisy') {   // zápisy: nahoře ty, které na webu ještě nejsou
        polozky.sort(function (a, b) { return (a.hotovo || kdy[a.klic] ? 1 : 0) - (b.hotovo || kdy[b.klic] ? 1 : 0); });
      }
      return '<h2 class="admin__h">' + g[1] + '</h2><p class="admin__muted">' + g[2] + '</p>' +
        (polozky.length ? '<div class="admin__list">' + polozky.map(function (p) {
          return '<div class="admin__item stis-polozka' + (otevreno[p.klic] ? ' is-otevreno' : '') + '"><div><strong class="admin__item-title">' + esc(p.popis) + '</strong>' +
            stav(stari(kdy[p.klic]), p.hotovo) + (otevreno[p.klic] ? ' <span class="stis-otevreno">otevřeno</span>' : '') + '</div>' +
            '<a class="btn btn--sm btn--ghost" href="' + esc(p.url) + '" target="_blank" rel="noopener" data-klic="' + esc(p.klic) + '">Otevřít na STIS ↗</a></div>';
        }).join('') + '</div>' : '<p class="stis-hotovo">✓ Vše aktuální — není potřeba nic nahrávat.</p>');
    }).join('');
    vykresliHromadne();
    $('seznam').innerHTML = html || (data.potreba.length
      ? '<p class="stis-hotovo">✓ Pro tento výběr není nic k nahrání.</p>'
      : '<p class="admin__muted">Seznam stránek se objeví po první automatické aktualizaci webu.</p>');
  }

  $('stis-filtr').addEventListener('click', function (e) {
    var b = e.target.closest('[data-druh], [data-tym]');
    if (!b) return;
    if (b.hasAttribute('data-druh')) filtrDruh = b.getAttribute('data-druh');
    else filtrTym = b.getAttribute('data-tym');
    try {
      sessionStorage.setItem('stis-filtr-druh', filtrDruh);
      sessionStorage.setItem('stis-filtr-tym', filtrTym);
    } catch (err) { /* nevadí */ }
    vykresli();
  });
  $('stis-filtr').addEventListener('change', function (e) {
    if (e.target.id === 'prepnout-vse') { zobrazitVse = e.target.checked; vykresli(); }
  });
  // otevřenou stránku označit, ať je vidět, kde jsem skončil
  $('seznam').addEventListener('click', function (e) {
    var a = e.target.closest('a[data-klic]');
    if (!a) return;
    otevreno[a.getAttribute('data-klic')] = true;
    setTimeout(vykresli, 0);
  });
  // po návratu na kartu (po odeslání stránky ze STIS) obnovit stavy „dnes“
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && data && !$('panel').hidden) nactiSeznam();
  });

  // ---------- „Poslat všechno“: okno STIS postupně načte všechny potřebné stránky ----------
  // Šetrně jako člověk: jedna stránka, pak PAUZA_S sekund pauza. Spouští se jen kliknutím
  // a jen pro stránky ze seznamu „potřeba nahrát“ (nejvýš MAX_STRANEK najednou).
  var PAUZA_S = 3, MAX_STRANEK = 60, CEKAT_S = 40;
  var hromadneBezi = false, hromadneStop = false, hromadneVysledek = '';
  var PORADI = { povinne: 0, zapisy: 1, obcas: 2, hraci: 3 };

  function seznamKNahrani() {
    if (!data) return [];
    return data.potreba.filter(potreba_nahrat).filter(function (p) {
      try { return klicStranky(new URL(p.url).pathname); } catch (e) { return false; }
    }).sort(function (a, b) { return PORADI[a.skupina] - PORADI[b.skupina]; }).slice(0, MAX_STRANEK);
  }

  function vykresliHromadne() {
    var el = $('hromadne');
    if (!el || hromadneBezi) return;
    var n = seznamKNahrani().length;
    el.innerHTML = '<div class="stis-hromadne">' + (hromadneVysledek ? '<p>' + hromadneVysledek + '</p>' : '') +
      (n ? '<button type="button" class="btn btn--sm" id="hromadne-start">⇪ Poslat i všechny ostatní potřebné stránky (' + n + ')</button>' +
        '<p class="admin__muted">Stránku STIS v druhé kartě nechte otevřenou. Stránky se načítají postupně, jedna za ' + PAUZA_S +
        ' s (asi ' + Math.max(1, Math.round(n * (PAUZA_S + 1) / 60)) + ' min).</p>'
        : (hromadneVysledek ? '' : '<p class="stis-hotovo">✓ Všechny stránky jsou aktuální.</p>')) + '</div>';
    var b = $('hromadne-start');
    if (b) b.addEventListener('click', spustitHromadne);
  }

  function pozadatStis(cesta) {
    return new Promise(function (hotovo, chyba) {
      var id = 'r' + Date.now() + Math.random().toString(36).slice(2, 7);
      var t = setTimeout(function () {
        cekaNa = null;
        chyba(new Error('Stránka STIS neodpovídá — nechte ji otevřenou a nepřecházejte na ní jinam.'));
      }, CEKAT_S * 1000);
      cekaNa = { id: id, hotovo: function (d) { clearTimeout(t); hotovo(d); } };
      try { stisOkno.postMessage({ typ: 'ttc-stahni', id: id, cesta: cesta }, STIS); }
      catch (e) { clearTimeout(t); cekaNa = null; chyba(new Error('Okno STIS je zavřené.')); }
    });
  }

  function spustitHromadne() {
    var fronta = seznamKNahrani();
    if (!fronta.length || !stisOkno) return;
    hromadneBezi = true; hromadneStop = false;
    var ok = 0, chyby = [], i = 0;
    var el = $('hromadne');
    function stav(text) {
      el.innerHTML = '<div class="stis-hromadne"><div class="stis-prubeh"><span style="width:' +
        Math.round(i / fronta.length * 100) + '%"></span></div><p>' + text + '</p>' +
        '<button type="button" class="btn btn--sm btn--ghost" id="hromadne-stop">Zastavit</button></div>';
      $('hromadne-stop').addEventListener('click', function () { hromadneStop = true; });
    }
    function konec(zprava) {
      hromadneBezi = false;
      hromadneVysledek = zprava;
      nactiSeznam();
    }
    function dalsi() {
      if (hromadneStop) return konec('Zastaveno. Nahráno ' + ok + ' z ' + fronta.length + ' stránek.');
      if (i >= fronta.length) {
        return konec('✓ Hotovo: nahráno ' + ok + ' z ' + fronta.length + ' stránek. Na webu se projeví za pár minut.' +
          (chyby.length ? '<br><span class="admin__msg">Nepovedlo se: ' + chyby.map(esc).join(', ') + '</span>' : ''));
      }
      var p = fronta[i], cesta = new URL(p.url).pathname;
      stav('Nahrávám ' + (i + 1) + ' z ' + fronta.length + ': <strong>' + esc(p.popis) + '</strong>');
      aktivita();
      pozadatStis(cesta).then(function (d) {
        if (d.typ !== 'ttc-stis' || typeof d.data !== 'string') throw new Error(d.zprava || 'chyba načtení');
        if (!(d.velikost > 2000)) throw new Error('STIS vrátil prázdnou stránku');
        return ulozStranku({ cesta: cesta, data: d.data, velikost: d.velikost });
      }).then(function () { ok++; }, function (err) {
        chyby.push(p.popis + ' (' + chybaUlozeni(err) + ')');
        if (/neodpovídá|zavřené|oprávnění/.test(String(err && err.message) + chybaUlozeni(err))) hromadneStop = true;
      }).then(function () {
        i++;
        setTimeout(dalsi, i < fronta.length && !hromadneStop ? PAUZA_S * 1000 : 0);
      });
    }
    dalsi();
  }

  // návod jde sbalit; po prvním sbalení zůstane sbalený i příště
  try { if (localStorage.getItem('stis-navod-zavreno') === '1') $('navod').open = false; } catch (e) { /* nevadí */ }
  $('navod').addEventListener('toggle', function () {
    try { localStorage.setItem('stis-navod-zavreno', $('navod').open ? '0' : '1'); } catch (e) { /* nevadí */ }
  });

  // ---------- záložka „Poslat na web TTC“ (bookmarklet) ----------
  // Běží na stránce STIS v prohlížeči uživatele: znovu načte právě otevřenou stránku
  // (jeden požadavek, jako při obnovení stránky), zkomprimuje ji a pošle ji tomuto oknu.
  function bookmarklet() {
    var cil = location.origin + location.pathname.replace(/[^/]*$/, '') + 'stis-import.html';
    var kod = function () {
      var W = '__CIL__', O = '__ORIGIN__';
      if (location.hostname.indexOf('ping-pong.cz') < 0) { alert('Tlačítko „Poslat na web TTC“ použijte na otevřené stránce STIS (stis.ping-pong.cz).'); return; }
      if (!window.CompressionStream) { alert('Tento prohlížeč je příliš starý. Použijte aktuální Chrome, Edge, Firefox nebo Safari.'); return; }
      var w = window.open(W, 'ttc-stis-import', 'width=600,height=780');
      if (!w) { alert('Prohlížeč zablokoval okno. Povolte pro stis.ping-pong.cz vyskakovací okna a zkuste to znovu.'); return; }
      var data = fetch(location.href, { credentials: 'include' }).then(function (r) { return r.arrayBuffer(); }).then(function (b) {
        return new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer().then(function (z) {
          var u = new Uint8Array(z), s = '';
          for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
          return { typ: 'ttc-stis', cesta: location.pathname, data: btoa(s), velikost: b.byteLength, verze: 2 };
        });
      });
      var nacti = function (cesta) {
        return fetch(cesta, { credentials: 'include' }).then(function (r) { return r.arrayBuffer(); }).then(function (b) {
          return new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer().then(function (z) {
            var u = new Uint8Array(z), s = '';
            for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
            return { typ: 'ttc-stis', cesta: cesta, data: btoa(s), velikost: b.byteLength };
          });
        });
      };
      if (window.__ttcStis) window.removeEventListener('message', window.__ttcStis);
      window.__ttcStis = function (e) {
        if (e.origin !== O) return;
        if (e.data === 'ttc-stis-pripraveno') {
          data.then(function (d) { e.source.postMessage(d, O); }, function (err) { e.source.postMessage({ typ: 'ttc-stis-chyba', zprava: String(err), verze: 2 }, O); });
          return;
        }
        var q = e.data;
        if (!q || q.typ !== 'ttc-stahni' || typeof q.cesta !== 'string' || !/^\/[A-Za-z0-9_\/.-]+$/.test(q.cesta) || /\.\./.test(q.cesta)) return;
        nacti(q.cesta).then(function (d) { d.id = q.id; e.source.postMessage(d, O); },
          function (err) { e.source.postMessage({ typ: 'ttc-stis-chyba', zprava: String(err), id: q.id }, O); });
      };
      window.addEventListener('message', window.__ttcStis);
    };
    var src = '(' + kod.toString() + ')()';
    src = src.replace('__CIL__', cil).replace('__ORIGIN__', location.origin).replace(/\n\s*/g, ' ');
    return 'javascript:' + encodeURIComponent(src);
  }
  var bm = $('bookmarklet');
  bm.href = bookmarklet();
  bm.addEventListener('click', function (e) {
    e.preventDefault();
    alert('Tlačítko nepoužívejte tady — přetáhněte ho myší do lišty záložek a klikejte na něj na stránkách STIS.');
  });

  // pro testy
  window.__ttcKlicStranky = klicStranky;
})();
