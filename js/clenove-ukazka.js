// TTC Bystřice — KLIKACÍ UKÁZKA členské sekce (clenove-ukazka.html).
// Jen návrh k předvedení: data jsou vymyšlená (zápasy odpovídají rozpisu, týmy soupiskám
// na STIS), nic se neukládá a nikam neodesílá — vše žije jen v paměti stránky.
//
// Role:   člen     — vidí své týmy (domovský + kde je na soupisce jako náhradník), tréninky, ankety
//         kapitán  — člen, který u svého týmu navíc řídí sestavu, připomínky a ankety týmu
//         správce  — (organizační pracovník) vidí a řídí celý klub, spravuje členy
//         admin    — totéž + technická správa webu (STIS, administrace, role admin)
// Při skutečném zavedení by tohle hlídala databáze (Supabase, RLS), ne prohlížeč.
(function () {
  var $app = document.getElementById('app');
  var TYMY_ABCD = ['A', 'B', 'C', 'D'];
  var SOUTEZ = { A: 'Okresní přebor', B: 'OS 1. třídy', C: 'OS 4. třídy', D: 'OS 5. třídy' };

  // soupisky na STIS (skutečné) a domovský tým (pro ukázku)
  var SOUPISKY = {"Šedivý Radek": "A", "Adamczyk Martin": "A", "Wawreczka Česlav": "A", "Sýkora Pavel": "A", "Bruk Tomáš": "AB",
    "Stonavský Luděk": "C", "Matloch Tadeusz": "AB", "Šedivý Milan": "AB", "Kolodziej Česlav": "AB", "Telecký Jaroslav": "ABC",
    "Szopa Richard": "ABC", "Marosz Daniel": "BCD", "Buda Boleslav": "ABC", "Šulák Jan": "BCD", "Ott Jiří Domink": "ACD",
    "Chrapek Jan": "BCD", "Blahoňovský Marek": "BCD", "Marosz Milan": "BCD", "Bojko Dominik": "ACD", "Lisztwan Leszek": "BCD",
    "Paszek Česlav": "CD", "Ebr Robert": "ACD", "Ebr Alexandr": "ACD", "Raszka Matěj": "ACD"};
  var DOMOV = {
    A: ['Šedivý Radek', 'Adamczyk Martin', 'Wawreczka Česlav', 'Sýkora Pavel', 'Matloch Tadeusz'],
    B: ['Bruk Tomáš', 'Šedivý Milan', 'Kolodziej Česlav', 'Telecký Jaroslav', 'Szopa Richard', 'Šulák Jan'],
    C: ['Buda Boleslav', 'Marosz Daniel', 'Chrapek Jan', 'Blahoňovský Marek', 'Stonavský Luděk', 'Marosz Milan'],
    D: ['Lisztwan Leszek', 'Paszek Česlav', 'Ott Jiří Domink', 'Bojko Dominik', 'Ebr Robert', 'Ebr Alexandr', 'Raszka Matěj']
  };
  var VSICHNI = Object.keys(SOUPISKY);

  // za koho se v ukázce díváme
  var POHLEDY = {
    clen:    { ja: 'Šulák Jan', osloveni: 'Honzo', popis: 'Člen' },
    kapitan: { ja: 'Telecký Jaroslav', osloveni: 'Jaroslave', popis: 'Kapitán týmu B' },
    spravce: { ja: 'Bruk Tomáš', osloveni: 'Tomáši', popis: 'Správce klubu' },
    admin:   { ja: 'Šulák Jan', osloveni: 'Honzo', popis: 'Admin webu' }
  };

  // zápasy podle rozpisu (kola 12–14)
  var ZAPASY = [
    ['A', 'Pá 8. 1.', '17:30', 'ST Kozlovice B', true], ['A', 'Ne 17. 1.', '10:00', 'KST Brušperk C', false], ['A', 'Pá 22. 1.', '17:30', 'TTC WS Slezan F-M B', true],
    ['B', 'So 9. 1.', '17:00', 'Sokol Palkovice', false], ['B', 'Pá 15. 1.', '17:30', 'Sokol Ropice', true], ['B', 'So 23. 1.', '17:00', 'Sokol Dobrá', false],
    ['C', 'Pá 8. 1.', '17:30', 'Sokol Myslík', true], ['C', 'Pá 15. 1.', '17:00', 'Slavoj Pstruží B', false], ['C', 'Pá 22. 1.', '17:30', 'Sokol Ropice D', true],
    ['D', 'So 9. 1.', '10:00', 'ST Kozlovice E', false], ['D', 'Pá 15. 1.', '17:30', 'SK Návsí C', true], ['D', 'Út 19. 1.', '17:30', 'SK Návsí D', false]
  ].map(function (z, i) {
    return { id: 'z' + i, druh: 'zapas', tym: z[0], den: z[1], cas: z[2], souper: z[3], doma: z[4], poradi: datumPoradi(z[1]) };
  });
  var TRENINKY = [
    ['Út 22. 12.', 'Vánoční trénink + turnaj ve čtyřhře', false], ['Út 29. 12.', '', true],
    ['Út 5. 1.', '', false], ['Čt 7. 1.', '', false], ['Út 12. 1.', '', false], ['Čt 14. 1.', '', false]
  ].map(function (t, i) {
    return { id: 't' + i, druh: 'trenink', den: t[0], cas: '18:00', pozn: t[1], zruseno: t[2], poradi: datumPoradi(t[0]) };
  });
  var UDALOSTI = ZAPASY.concat(TRENINKY);
  function datumPoradi(d) {   // „Pá 8. 1.“ -> číslo pro řazení (prosinec 2026 před lednem 2027)
    var m = /(\d+)\. (\d+)\./.exec(d); var den = +m[1], mes = +m[2];
    return (mes === 12 ? 0 : mes * 100) + den;
  }
  function udalost(id) { return UDALOSTI.filter(function (u) { return u.id === id; })[0]; }
  // přeložený zápas: nový termín žije ve stavu (u.den/u.cas jsou termíny z rozpisu)
  function kdyDen(u) { var p = stav.prelozeno[u.id]; return p ? p.den : u.den; }
  function kdyCas(u) { var p = stav.prelozeno[u.id]; return p ? p.cas : u.cas; }
  function poradi(u) { var p = stav.prelozeno[u.id]; return p ? p.poradi : u.poradi; }
  var DNY = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
  function denZData(iso) {   // „2027-01-16“ -> „So 16. 1.“
    var d = new Date(iso + 'T12:00:00');
    return DNY[d.getDay()] + ' ' + d.getDate() + '. ' + (d.getMonth() + 1) + '.';
  }
  function isoZTerminu(den) {   // „Pá 15. 1.“ -> „2027-01-15“ (ukázka: prosinec 2026, leden 2027)
    var m = /(\d+)\. (\d+)\./.exec(den), mes = +m[2];
    return (mes === 12 ? '2026' : '2027') + '-' + String(mes).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
  }

  // vymyšlené odpovědi (deterministicky, ať je ukázka pokaždé stejná)
  function hash(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h; }
  function vymyslena(id, jmeno, trenink) {
    var r = hash(id + jmeno) % 10;
    if (trenink) return r < 5 ? 'ano' : r < 7 ? 'ne' : null;
    return r < 6 ? 'ano' : r < 7 ? 'mozna' : r < 9 ? 'ne' : null;
  }

  var stav;
  function vychoziStav() {
    var clenove = {};
    VSICHNI.forEach(function (j) {
      var domov = TYMY_ABCD.filter(function (t) { return DOMOV[t].indexOf(j) >= 0; })[0];
      clenove[j] = { role: 'clen', domov: domov, ucet: hash(j) % 4 !== 0 };
    });
    clenove['Šulák Jan'].role = 'clen';     // výchozí pohled „Člen“ (přepínač ho mění na admina)
    clenove['Bruk Tomáš'].role = 'spravce';
    clenove['Šulák Jan'].ucet = clenove['Bruk Tomáš'].ucet = clenove['Telecký Jaroslav'].ucet = true;
    var odp = {};
    UDALOSTI.forEach(function (u) {
      odp[u.id] = {};
      var kdo = u.druh === 'trenink' ? VSICHNI : DOMOV[u.tym];
      kdo.forEach(function (j) { var o = vymyslena(u.id, j, u.druh === 'trenink'); if (o) odp[u.id][j] = o; });
    });
    ['Šulák Jan', 'Telecký Jaroslav', 'Bruk Tomáš'].forEach(function (j) {   // „já“ ještě neodpověděl
      ZAPASY.forEach(function (u) { if (u.tym === 'B') delete odp[u.id][j]; });
      ['t3', 't4', 't5'].forEach(function (t) { delete odp[t][j]; });
      odp.t0[j] = 'ano'; odp.t2[j] = 'ano';
    });
    return {
      prihlasen: false, pohled: 'prehled', detail: null, persona: 'clen',
      clenove: clenove,
      kapitani: { A: 'Šedivý Radek', B: 'Telecký Jaroslav', C: 'Buda Boleslav', D: 'Lisztwan Leszek' },
      odp: odp, sestavy: {}, zruseno: {}, prelozeno: {}, nahradnici: {},   // nahradnici[idZapasu] = true → kapitán požádal o výpomoc
      ankety: [
        { id: 'a0', otazka: 'Kdy uděláme vánoční posezení?', vice: true, uzavre: 'Čt 17. 12. 20:00', autor: 'Bruk Tomáš', pro: '',
          moznosti: ['Pá 18. 12. od 18:00', 'So 19. 12. od 17:00', 'Ne 27. 12. od 16:00'],
          hlasy: [['Bruk Tomáš', 'Buda Boleslav', 'Ebr Robert', 'Ebr Alexandr', 'Szopa Richard', 'Paszek Česlav', 'Raszka Matěj'],
                  ['Sýkora Pavel', 'Chrapek Jan'],
                  ['Adamczyk Martin', 'Šedivý Radek', 'Marosz Milan', 'Bojko Dominik', 'Lisztwan Leszek']] },
        { id: 'a1', otazka: 'Hrajeme v B-týmu domácí zápasy radši v pátek, nebo v sobotu?', vice: false, uzavre: 'Ne 10. 1.', autor: 'Telecký Jaroslav', pro: 'B',
          moznosti: ['Pátek 17:30', 'Sobota 10:00'], hlasy: [['Šedivý Milan', 'Kolodziej Česlav'], ['Szopa Richard']] },
        { id: 'a2', otazka: 'Objednáme nové klubové dresy?', vice: false, uzavre: 'Ne 10. 1.', autor: 'Bruk Tomáš', pro: '',
          moznosti: ['Ano — černo-žluté jako logo', 'Ano — jiná barva', 'Ne, staré stačí'],
          hlasy: [['Šedivý Milan', 'Kolodziej Česlav', 'Ott Jiří Domink', 'Stonavský Luděk', 'Marosz Daniel', 'Wawreczka Česlav'],
                  ['Matloch Tadeusz', 'Blahoňovský Marek'], ['Sýkora Pavel']] }
      ]
    };
  }
  stav = vychoziStav();

  // ---------- kdo jsem a co smím ----------
  function ja() { return POHLEDY[stav.persona].ja; }
  function mojeRole() { return stav.clenove[ja()].role; }
  function celyKlub() { return mojeRole() === 'spravce' || mojeRole() === 'admin'; }
  function mojeTymy() { return SOUPISKY[ja()].split(''); }
  function domov(j) { return stav.clenove[j || ja()].domov; }
  function jsemKapitan(t) { return stav.kapitani[t] === ja(); }
  function ridimTym(t) { return celyKlub() || jsemKapitan(t); }
  function vidimTym(t) { return celyKlub() || mojeTymy().indexOf(t) >= 0; }
  function nahradniciTymu(t) { return VSICHNI.filter(function (j) { return SOUPISKY[j].indexOf(t) >= 0 && domov(j) !== t; }); }
  function hracTymu(t) { return VSICHNI.filter(function (j) { return domov(j) === t; }); }
  // může „já“ na zápas odpovídat? (domovský tým, nebo náhradník, když kapitán požádal o výpomoc)
  function odpovidam(u) {
    if (u.druh === 'trenink') return true;
    if (domov() === u.tym) return true;
    return SOUPISKY[ja()].indexOf(u.tym) >= 0 && !!stav.nahradnici[u.id];
  }
  function zruseno(u) { return u.zruseno || stav.zruseno[u.id]; }
  function smimHlasovat(a) { return !a.pro || mojeTymy().indexOf(a.pro) >= 0 || celyKlub(); }
  function hlasoval(a) { return a.hlasy.some(function (h) { return h.indexOf(ja()) >= 0; }); }
  function cekajici() {
    return UDALOSTI.filter(function (u) { return odpovidam(u) && !zruseno(u) && !stav.odp[u.id][ja()]; }).length +
      stav.ankety.filter(function (a) { return smimHlasovat(a) && !hlasoval(a); }).length;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function kratce(j) { var p = j.split(' '); return p.slice(1).join(' ') + ' ' + p[0]; }   // „Šulák Jan“ -> „Jan Šulák“
  function popisRole(j) {
    var r = stav.clenove[j].role, kap = TYMY_ABCD.filter(function (t) { return stav.kapitani[t] === j; });
    return r === 'admin' ? 'Admin webu' : r === 'spravce' ? 'Správce klubu' : kap.length ? 'Kapitán týmu ' + kap.join(', ') : 'Člen';
  }

  // ---------- upozornění a hlášky ----------
  var tNotif, tToast;
  function notifikace(text) {
    document.getElementById('notif-text').textContent = text;
    var n = document.getElementById('notif'); n.classList.add('is-videt');
    clearTimeout(tNotif); tNotif = setTimeout(function () { n.classList.remove('is-videt'); }, 4200);
  }
  function hlaska(text) {
    var t = document.getElementById('toast'); t.textContent = text; t.classList.add('is-videt');
    clearTimeout(tToast); tToast = setTimeout(function () { t.classList.remove('is-videt'); }, 2600);
  }

  // ---------- karty ----------
  function nazevUdalosti(u) {
    if (u.druh === 'trenink') return 'Trénink' + (u.pozn ? ' — ' + u.pozn : '');
    var my = 'TTC Bystřice' + (u.tym === 'A' ? '' : ' ' + u.tym);
    return u.doma ? my + ' – ' + u.souper : u.souper + ' – ' + my;
  }
  function souhrn(u) {
    var o = stav.odp[u.id], c = { ano: 0, mozna: 0, ne: 0 }, nic = 0;
    (u.druh === 'trenink' ? VSICHNI : hracTymu(u.tym)).forEach(function (j) { if (o[j]) c[o[j]]++; else nic++; });
    return c.ano + '× ' + (u.druh === 'trenink' ? 'přijde' : 'může') + ' · ' +
      (u.druh === 'trenink' ? '' : c.mozna + '× možná · ') + c.ne + '× ne · ' + nic + ' bez odpovědi';
  }
  function kartaUdalosti(u, bezOdkazu) {
    var moje = stav.odp[u.id][ja()], zrus = zruseno(u), muzu = odpovidam(u);
    var s = stav.sestavy[u.id], horni = '';
    if (u.druh === 'zapas' && s && s.potvrzena && (domov() === u.tym || s.hraci.indexOf(ja()) >= 0)) {
      horni = s.hraci.indexOf(ja()) >= 0 ? '<span class="cl-hraje cl-hraje--ano">✓ Hraješ — sestava potvrzena</span>'
        : '<span class="cl-hraje cl-hraje--ne">Tentokrát nehraješ</span>';
    }
    var stitek = u.druh === 'zapas' ? (domov() === u.tym ? 'tvůj tým' : SOUPISKY[ja()].indexOf(u.tym) >= 0 ? 'jsi náhradník' : 'přehled klubu') : '';
    var volby = u.druh === 'trenink' ? [['ano', '✓ Přijdu'], ['ne', '✗ Nepřijdu']] : [['ano', '✓ Můžu'], ['mozna', '? Možná'], ['ne', '✗ Nemůžu']];
    var telo;
    if (zrus) telo = '<p class="cl-otazka"><strong>Zrušeno</strong> — trénink nebude.</p>';
    else if (muzu) {
      telo = horni + '<p class="cl-otazka">' + (u.druh === 'trenink' ? 'Přijdeš?' : domov() === u.tym ? 'Můžeš hrát?' : 'Kapitán prosí o výpomoc — můžeš?') + '</p>' +
        '<div class="cl-volby">' + volby.map(function (v) {
          return '<button type="button" class="cl-volba' + (moje === v[0] ? ' is-' + v[0] : '') + '" data-odp="' + u.id + '|' + v[0] + '">' + v[1] + '</button>';
        }).join('') + '</div>';
    } else if (SOUPISKY[ja()].indexOf(u.tym) >= 0) {
      telo = horni + '<p class="cl-otazka">Jsi na soupisce jako náhradník. Kapitán zatím o výpomoc nežádal.</p>' +
        '<div class="cl-volby"><button type="button" class="cl-volba" data-odp="' + u.id + '|ano">🙋 Nabídnout výpomoc</button></div>';
    } else telo = '';
    return '<div class="cl-karta' + (muzu && !moje && !zrus ? ' is-ceka' : '') + (zrus ? ' is-zruseno' : '') + '">' +
      '<div class="cl-meta">' + (u.druh === 'trenink' ? '💪 Trénink' : '🏓 Zápas · <b>Tým ' + u.tym + '</b> · ' + SOUTEZ[u.tym] + ' · ' + stitek) + '</div>' +
      '<p class="cl-nadpis">' + esc(kdyDen(u)) + ' ' + kdyCas(u) + (u.druh === 'zapas' ? ' · ' + (u.doma ? 'doma' : 'venku') : '') + '</p>' +
      (stav.prelozeno[u.id] ? '<span class="cl-hraje cl-hraje--prelozeno">⇄ Přeloženo z ' + esc(u.den) + ' ' + u.cas +
        (stav.prelozeno[u.id].duvod ? ' — ' + esc(stav.prelozeno[u.id].duvod) : '') + '</span>' : '') +
      '<p class="cl-pod">' + esc(nazevUdalosti(u)) + (u.druh === 'trenink' ? ' · herna ZŠ Bystřice' : '') + '</p>' + telo +
      (zrus || bezOdkazu ? '' : '<div class="cl-souhrn"><span>' + souhrn(u) + '</span><button type="button" class="cl-odkaz" data-detail="' + u.id + '">' +
        (u.druh === 'zapas' && ridimTym(u.tym) ? 'Sestava a kdo může →' : u.druh === 'zapas' ? 'Kdo může →' : 'Kdo přijde →') + '</button></div>') +
      (u.druh === 'trenink' && celyKlub() && !bezOdkazu && !u.zruseno ? '<div class="cl-akce">' + (zrus
        ? '<button type="button" class="btn btn--sm btn--ghost" data-obnovit="' + u.id + '">Obnovit trénink</button>'
        : '<button type="button" class="btn btn--sm btn--ghost" data-zrusit="' + u.id + '">Zrušit trénink</button>') + '</div>' : '') +
      '</div>';
  }
  function kartaAnkety(a) {
    var celkem = a.hlasy.reduce(function (n, h) { return n + h.length; }, 0) || 1, smim = smimHlasovat(a);
    return '<div class="cl-karta' + (smim && !hlasoval(a) ? ' is-ceka' : '') + '">' +
      '<div class="cl-meta">📊 Anketa · ' + (a.pro ? '<b>Tým ' + a.pro + '</b>' : 'celý klub') + ' · uzavře se ' + esc(a.uzavre) + '</div>' +
      '<p class="cl-nadpis">' + esc(a.otazka) + '</p>' +
      '<p class="cl-pod">' + (smim ? (a.vice ? 'Můžeš vybrat víc možností.' : 'Vyber jednu možnost.') : 'Hlasují jen hráči týmu ' + a.pro + ' — ty vidíš výsledky.') +
      ' Založil(a): ' + esc(kratce(a.autor)) + '</p>' +
      a.moznosti.map(function (m, i) {
        var moje = a.hlasy[i].indexOf(ja()) >= 0;
        return '<button type="button" class="cl-moznost' + (moje ? ' is-moje' : '') + '"' + (smim ? ' data-hlas="' + a.id + '|' + i + '"' : ' disabled') +
          ' title="' + esc(a.hlasy[i].map(kratce).join(', ')) + '">' +
          '<span class="bar" style="width:' + Math.round(a.hlasy[i].length / celkem * 100) + '%"></span>' +
          '<span class="chk"></span><span>' + esc(m) + '</span><span class="n">' + a.hlasy[i].length + '</span></button>';
      }).join('') +
      '<div class="cl-souhrn"><span>Hlasovalo ' + new Set([].concat.apply([], a.hlasy)).size + ' členů</span>' +
      '<button type="button" class="cl-odkaz" data-wa="' + a.id + '">Sdílet do WhatsAppu</button></div></div>';
  }

  // ---------- obrazovky ----------
  function taby() {
    var n = cekajici();
    var t = [['prehled', 'Přehled' + (n ? '<span class="cl-badge">' + n + '</span>' : '')], ['zapasy', 'Zápasy'], ['treninky', 'Tréninky'], ['ankety', 'Ankety']];
    if (celyKlub()) t.push(['clenove', 'Členové']);
    return '<div class="cl-taby">' + t.map(function (x) {
      return '<button type="button" data-pohled="' + x[0] + '"' + (stav.pohled === x[0] && !stav.detail ? ' class="is-active"' : '') + '>' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  function kdoJsem() {
    var r = mojeRole(), kap = TYMY_ABCD.filter(jsemKapitan);
    var radky = [];
    radky.push('<b>Týmy:</b> ' + mojeTymy().map(function (t) {
      return t + (t === domov() ? ' (domovský)' : ' (náhradník)') + (jsemKapitan(t) ? ' — <b>kapitán</b>' : '');
    }).join(', '));
    if (r === 'spravce') radky.push('<b>Jako správce klubu</b> vidíš a řídíš všechny týmy, tréninky, ankety a členy.');
    else if (r === 'admin') radky.push('<b>Jako admin webu</b> máš totéž co správce a navíc technickou správu webu.');
    else if (kap.length) radky.push('<b>Jako kapitán</b> týmu ' + kap.join(', ') + ' vidíš všechny odpovědi, skládáš sestavu, připomínáš a zakládáš ankety týmu. V ostatních týmech jsi normální člen.');
    else radky.push('Vidíš zápasy svých týmů, tréninky a ankety. Ostatní týmy nevidíš.');
    return '<div class="cl-karta cl-kdo"><p class="cl-pod" style="margin:0">' + radky.join('<br>') + '</p></div>';
  }

  function prehled() {
    var moje = UDALOSTI.filter(function (u) { return odpovidam(u) && !zruseno(u); }).sort(function (a, b) { return poradi(a) - poradi(b); });
    var ceka = moje.filter(function (u) { return !stav.odp[u.id][ja()]; });
    var ankety = stav.ankety.filter(function (a) { return smimHlasovat(a) && !hlasoval(a); });
    var hotovo = moje.filter(function (u) { return stav.odp[u.id][ja()]; });
    var slovo = { ano: '✓ ano', mozna: '? možná', ne: '✗ ne' };
    return kdoJsem() +
      '<h3 class="cl-h">Čeká na tvou odpověď (' + (ceka.length + ankety.length) + ')</h3>' +
      (ceka.length + ankety.length ? ceka.slice(0, 4).map(function (u) { return kartaUdalosti(u); }).join('') + ankety.map(kartaAnkety).join('') +
        (ceka.length > 4 ? '<p class="cl-pod">…a dalších ' + (ceka.length - 4) + ' v záložkách Zápasy a Tréninky.</p>' : '')
        : '<div class="cl-karta"><p class="cl-nadpis">✓ Vše máš zodpovězeno</p><p class="cl-pod" style="margin:0">Až přibude zápas nebo anketa, uvidíš ji tady (a přijde ti upozornění).</p></div>') +
      (hotovo.length ? '<h3 class="cl-h">Už odpovězeno</h3><div class="cl-karta">' + hotovo.map(function (u) {
        return '<div class="cl-radek"><span>' + esc(kdyDen(u)) + ' · ' + (u.druh === 'trenink' ? 'Trénink' : 'Zápas ' + u.tym + ' – ' + esc(u.souper)) + '</span>' +
          '<span>' + slovo[stav.odp[u.id][ja()]] + ' · <button type="button" class="cl-odkaz" data-detail="' + u.id + '">změnit</button></span></div>';
      }).join('') + '</div>' : '');
  }

  function seznamZapasu() {
    var html = '<p class="cl-pod" style="margin-top:-6px">Ankety na zápasy vznikají samy z rozpisu ze STIS. ' +
      (celyKlub() ? 'Jako ' + (mojeRole() === 'admin' ? 'admin' : 'správce') + ' vidíš všechny týmy.' : 'Vidíš jen týmy, na jejichž soupisce jsi.') + '</p>';
    var poradi = [domov()].concat(TYMY_ABCD.filter(function (t) { return t !== domov(); }));
    poradi.forEach(function (t) {
      if (!vidimTym(t)) return;
      var nadpis = 'Tým ' + t + ' · ' + SOUTEZ[t] + (t === domov() ? ' — tvůj domovský tým' : SOUPISKY[ja()].indexOf(t) >= 0 ? ' — jsi náhradník' : '') +
        (jsemKapitan(t) ? ' · kapitán' : '');
      html += '<h3 class="cl-h">' + nadpis + '</h3>' + ZAPASY.filter(function (u) { return u.tym === t; }).map(function (u) { return kartaUdalosti(u); }).join('');
    });
    var skryte = TYMY_ABCD.filter(function (t) { return !vidimTym(t); });
    if (skryte.length) html += '<p class="cl-pod">Tým ' + skryte.join(', ') + ' nevidíš — nejsi na jeho soupisce.</p>';
    return html;
  }

  function seznamTreninku() {
    return '<p class="cl-pod" style="margin-top:-6px">Tréninky se zakládají samy podle rozvrhu (út a čt 18:00) a vidí je všichni. ' +
      (celyKlub() ? 'Jako ' + (mojeRole() === 'admin' ? 'admin' : 'správce') + ' můžeš trénink zrušit (a zase obnovit) — všichni dostanou upozornění.'
        : 'Zrušit ho může správce klubu (Tomáš Bruk) nebo admin.') + '</p>' +
      TRENINKY.map(function (u) { return kartaUdalosti(u); }).join('');
  }

  function seznamAnket() {
    var kap = TYMY_ABCD.filter(jsemKapitan), smimZalozit = celyKlub() || kap.length;
    var pro = celyKlub() ? [['', 'celý klub']].concat(TYMY_ABCD.map(function (t) { return [t, 'Tým ' + t]; })) : kap.map(function (t) { return [t, 'Tým ' + t]; });
    return (smimZalozit
      ? '<form class="cl-karta cl-form" id="nova-anketa"><p class="cl-nadpis" style="margin-bottom:12px">Nová anketa</p>' +
        '<label>Otázka<input type="text" name="otazka" required maxlength="120" placeholder="např. Jedeme na turnaj do Třince?"></label>' +
        '<label>Možnost 1<input type="text" name="m1" required placeholder="Ano"></label>' +
        '<label>Možnost 2<input type="text" name="m2" required placeholder="Ne"></label>' +
        '<label>Možnost 3 (nepovinná)<input type="text" name="m3"></label>' +
        '<label>Hlasují<select name="pro">' + pro.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select></label>' +
        '<label class="chk-radek"><input type="checkbox" name="vice"> Lze vybrat víc možností</label>' +
        '<div class="cl-akce"><button type="submit" class="btn btn--sm">Zveřejnit a upozornit členy</button></div>' +
        (celyKlub() ? '' : '<p class="cl-pod" style="margin:10px 0 0">Jako kapitán zakládáš ankety pro svůj tým. Ankety pro celý klub zakládá správce.</p>') + '</form>'
      : '<p class="cl-pod" style="margin-top:-6px">Ankety vidí všichni. Zakládají je kapitáni (pro svůj tým) a správce klubu (pro kohokoliv).</p>') +
      stav.ankety.map(kartaAnkety).join('');
  }

  function clenove() {
    var admin = mojeRole() === 'admin';
    var html = '<p class="cl-pod" style="margin-top:-6px">Seznam hráčů ze soupisek STIS. Týmy jsou předvyplněné ze soupisek — určíš jen domovský tým, roli a kapitány.</p>';
    if (admin) {
      html += '<div class="cl-karta"><p class="cl-nadpis">⚙️ Technická správa webu</p><p class="cl-pod" style="margin:0 0 10px">Vidí jen admin.</p>' +
        '<div class="cl-akce" style="margin-top:0"><a class="btn btn--sm btn--ghost" href="admin.html">Administrace webu</a>' +
        '<a class="btn btn--sm btn--ghost" href="stis-import.html">Data ze STIS</a></div></div>';
    }
    html += '<h3 class="cl-h">Kapitáni týmů</h3><div class="cl-karta cl-form">' + TYMY_ABCD.map(function (t) {
      var kandidati = VSICHNI.filter(function (j) { return SOUPISKY[j].indexOf(t) >= 0; });
      return '<label>Tým ' + t + ' — ' + SOUTEZ[t] + '<select data-kapitan="' + t + '"><option value="">— nikdo —</option>' + kandidati.map(function (j) {
        return '<option value="' + esc(j) + '"' + (stav.kapitani[t] === j ? ' selected' : '') + '>' + esc(kratce(j)) + '</option>';
      }).join('') + '</select></label>';
    }).join('') + '</div>';
    html += '<h3 class="cl-h">Členové (' + VSICHNI.length + ')</h3>';
    html += VSICHNI.slice().sort(function (a, b) { return a.localeCompare(b, 'cs'); }).map(function (j) {
      var c = stav.clenove[j], tymy = SOUPISKY[j].split('');
      var role = [['clen', 'člen'], ['spravce', 'správce klubu']].concat(admin || c.role === 'admin' ? [['admin', 'admin webu']] : []);
      var zamceno = !admin && c.role === 'admin';
      return '<div class="cl-karta cl-clen"><div class="cl-clen__hlava"><p class="cl-nadpis">' + esc(kratce(j)) + '</p>' +
        '<span class="tag">' + esc(popisRole(j)) + '</span></div>' +
        '<div class="cl-clen__radky">' +
        '<label>Role<select data-role-clena="' + esc(j) + '"' + (zamceno ? ' disabled title="Admina může změnit jen admin"' : '') + '>' + role.map(function (r) {
          return '<option value="' + r[0] + '"' + (c.role === r[0] ? ' selected' : '') + '>' + r[1] + '</option>';
        }).join('') + '</select></label>' +
        '<label>Domovský tým<select data-domov="' + esc(j) + '">' + tymy.map(function (t) {
          return '<option' + (c.domov === t ? ' selected' : '') + '>' + t + '</option>';
        }).join('') + '</select></label>' +
        '<div class="cl-clen__tymy">Na soupisce: ' + tymy.map(function (t) { return t === c.domov ? '<b>' + t + ' ★</b>' : t + ' (náhr.)'; }).join(' · ') + '</div>' +
        '</div>' +
        '<div class="cl-clen__ucet">' + (c.ucet ? '<span>✓ účet aktivní</span>'
          : '<input type="email" placeholder="e-mail hráče" aria-label="E-mail"><button type="button" class="btn btn--sm" data-pozvat="' + esc(j) + '">Pozvat</button>') + '</div></div>';
    }).join('');
    return html;
  }

  function detail(u) {
    if (u.druh === 'zapas' && !vidimTym(u.tym)) return '<p>Tento tým nevidíš.</p>';
    var o = stav.odp[u.id], ridim = u.druh === 'zapas' && ridimTym(u.tym);
    var skup = { ano: [], mozna: [], ne: [], nic: [] };
    (u.druh === 'trenink' ? VSICHNI : hracTymu(u.tym)).forEach(function (j) { skup[o[j] || 'nic'].push(j); });
    var sloupec = function (nadpis, l) {
      return '<div><h4>' + nadpis + ' (' + l.length + ')</h4><ul>' + (l.length ? l.map(function (j) { return '<li>' + esc(kratce(j)) + '</li>'; }).join('') : '<li style="color:var(--grey-dark)">—</li>') + '</ul></div>';
    };
    var html = '<button type="button" class="cl-zpet" data-pohled="' + stav.pohled + '">← Zpět</button>' + kartaUdalosti(u, true) +
      '<div class="cl-karta"><div class="cl-sloupce">' +
      sloupec(u.druh === 'trenink' ? 'Přijdou' : 'Můžou hrát', skup.ano) +
      (u.druh === 'zapas' ? sloupec('Možná', skup.mozna) : '') + sloupec(u.druh === 'trenink' ? 'Nepřijdou' : 'Nemůžou', skup.ne) +
      sloupec('Bez odpovědi', skup.nic) + '</div>' +
      (ridim && skup.nic.length ? '<div class="cl-akce"><button type="button" class="btn btn--sm btn--ghost" data-pripomenout="' + u.id + '">🔔 Připomenout těm, kdo neodpověděli (' + skup.nic.length + ')</button></div>' : '') +
      '</div>';
    if (u.druh !== 'zapas') return html;

    if (ridimTym(u.tym)) {
      var pr = stav.prelozeno[u.id];
      html += '<h3 class="cl-h">Přeložit zápas</h3><form class="cl-karta cl-form" id="prelozit" data-id="' + u.id + '">' +
        '<p class="cl-pod" style="margin-top:0">Termín z rozpisu: <b style="color:var(--white)">' + esc(u.den) + ' ' + u.cas + '</b>' +
        (pr ? ' · teď přeloženo na <b style="color:var(--yellow)">' + esc(pr.den) + ' ' + pr.cas + '</b>' : '') + '</p>' +
        '<div class="cl-clen__radky"><label>Nový den<input type="date" name="datum" required value="' + isoZTerminu(kdyDen(u)) + '" min="2026-12-16" max="2027-06-30"></label>' +
        '<label>Začátek<input type="time" name="cas" required value="' + kdyCas(u) + '" step="900"></label></div>' +
        '<label style="margin-top:12px">Důvod (uvidí hráči, nepovinné)<input type="text" name="duvod" maxlength="100" placeholder="např. soupeř nemá hernu" value="' + esc(pr ? pr.duvod : '') + '"></label>' +
        '<div class="cl-akce"><button type="submit" class="btn btn--sm">Přeložit a dát vědět hráčům</button>' +
        (pr ? '<button type="button" class="btn btn--sm btn--ghost" data-zpet-termin="' + u.id + '">Vrátit původní termín</button>' : '') + '</div>' +
        '<p class="cl-pod" style="margin:10px 0 0">Odpovědi hráčů se vynulují (nový termín se musí potvrdit znovu). ' +
        'Přeložení je potřeba dohodnout se soupeřem a nahlásit svazu — tady se tím jen informují hráči.</p></form>';
    }
    var nahr = nahradniciTymu(u.tym), pozadano = !!stav.nahradnici[u.id];
    var nahrAno = nahr.filter(function (j) { return o[j] === 'ano'; });
    html += '<h3 class="cl-h">Náhradníci (na soupisce ' + u.tym + ', domovský tým jiný)</h3><div class="cl-karta">' +
      (nahr.length ? nahr.map(function (j) {
        return '<div class="cl-radek"><span>' + esc(kratce(j)) + ' <small style="color:var(--grey)">(domovský ' + domov(j) + ')</small></span><span>' +
          (o[j] === 'ano' ? '✓ může vypomoct' : o[j] === 'ne' ? '✗ nemůže' : o[j] === 'mozna' ? '? možná' : pozadano ? 'bez odpovědi' : '—') + '</span></div>';
      }).join('') : '<p class="cl-pod" style="margin:0">Tým nemá náhradníky.</p>') +
      (ridim && nahr.length && !pozadano ? '<div class="cl-akce"><button type="button" class="btn btn--sm btn--ghost" data-pozadat="' + u.id + '">🙋 Požádat náhradníky o výpomoc</button></div>' : '') +
      (pozadano ? '<p class="cl-pod" style="margin:10px 0 0">Kapitán požádal o výpomoc — náhradníci dostali upozornění.</p>' : '') + '</div>';

    var s = stav.sestavy[u.id] || { hraci: [], potvrzena: false };
    if (ridim) {
      var kandidati = skup.ano.concat(skup.mozna).concat(nahrAno);
      html += '<h3 class="cl-h">Sestava (' + (jsemKapitan(u.tym) ? 'jsi kapitán' : 'jako správce') + ' — 4 hráči)</h3><div class="cl-karta cl-sestava">' +
        kandidati.map(function (j) {
          var poz = nahrAno.indexOf(j) >= 0 ? 'náhradník z týmu ' + domov(j) : o[j] === 'mozna' ? 'možná' : 'může';
          return '<label><input type="checkbox" data-sestava="' + u.id + '" value="' + esc(j) + '"' + (s.hraci.indexOf(j) >= 0 ? ' checked' : '') + '> ' +
            esc(kratce(j)) + '<small>' + poz + '</small></label>';
        }).join('') +
        '<div class="cl-akce"><button type="button" class="btn btn--sm" data-potvrdit="' + u.id + '">' + (s.potvrzena ? 'Uložit změnu sestavy' : 'Potvrdit sestavu a dát vědět hráčům') + '</button>' +
        '<button type="button" class="btn btn--sm btn--ghost" data-wa="' + u.id + '">Sdílet do WhatsAppu</button></div>' +
        '<p class="cl-pod" id="sestava-info" style="margin:10px 0 0">Vybráno ' + s.hraci.length + ' ze 4.</p></div>';
    } else if (s.potvrzena) {
      html += '<h3 class="cl-h">Sestava</h3><div class="cl-karta">' + s.hraci.map(function (j) { return '<div class="cl-radek"><span>' + esc(kratce(j)) + '</span><span>hraje</span></div>'; }).join('') + '</div>';
    } else {
      html += '<p class="cl-pod">Sestavu zatím kapitán (' + esc(kratce(stav.kapitani[u.tym] || '—')) + ') nepotvrdil.</p>';
    }
    return html;
  }

  function prihlaseni() {
    return '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Pro členy</h1>' +
      '<p class="cl-pod">Přihlaste se svým účtem. Účet vám založí správce oddílu (pozvánkou na e-mail). Na svém mobilu zůstanete přihlášeni.</p>' +
      '<form id="login"><label>E-mail<input type="email" value="clen@example.cz" required></label>' +
      '<label>Heslo<input type="password" value="ukazka123" required></label>' +
      '<button type="submit" class="btn" style="width:100%">Přihlásit se</button></form>' +
      '<p class="cl-pod" style="margin:12px 0 0;font-size:.8rem">V ukázce stačí kliknout — údaje jsou předvyplněné a nikam se neposílají. Nahoře ve žlutém pruhu přepínáte, za koho se díváte.</p></div>';
  }

  function vykresli() {
    document.querySelectorAll('.uk-role [data-role]').forEach(function (x) { x.classList.toggle('is-active', x.dataset.role === stav.persona); });
    if (!stav.prihlasen) { $app.innerHTML = prihlaseni(); return; }
    if (stav.pohled === 'clenove' && !celyKlub()) stav.pohled = 'prehled';
    var obsah = stav.detail ? detail(udalost(stav.detail))
      : { prehled: prehled, zapasy: seznamZapasu, treninky: seznamTreninku, ankety: seznamAnket, clenove: clenove }[stav.pohled]();
    $app.innerHTML = '<div class="cl-hlava"><h1>Ahoj, ' + POHLEDY[stav.persona].osloveni + ' 👋</h1>' +
      '<span class="tag">' + esc(kratce(ja())) + ' · ' + esc(popisRole(ja())) + '</span></div>' + taby() + obsah;
  }

  // ---------- kliknutí ----------
  $app.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var d = b.dataset, u, a;
    if (d.pohled) { stav.pohled = d.pohled; stav.detail = null; vykresli(); window.scrollTo(0, 0); return; }
    if (d.detail) { stav.detail = d.detail; vykresli(); window.scrollTo(0, 0); return; }
    if (d.odp) {
      var p = d.odp.split('|'), o = stav.odp[p[0]];
      if (o[ja()] === p[1] && odpovidam(udalost(p[0]))) delete o[ja()]; else o[ja()] = p[1];
      hlaska(o[ja()] ? 'Odpověď uložena ✓' : 'Odpověď zrušena');
      vykresli(); return;
    }
    if (d.hlas) {
      var q = d.hlas.split('|'); a = stav.ankety.filter(function (x) { return x.id === q[0]; })[0];
      var i = +q[1], uz = a.hlasy[i].indexOf(ja()) >= 0;
      if (!a.vice) a.hlasy.forEach(function (h) { var k = h.indexOf(ja()); if (k >= 0) h.splice(k, 1); });
      if (uz) { var k2 = a.hlasy[i].indexOf(ja()); if (k2 >= 0) a.hlasy[i].splice(k2, 1); } else a.hlasy[i].push(ja());
      hlaska('Hlas uložen ✓'); vykresli(); return;
    }
    if (d.zrusit) {
      stav.zruseno[d.zrusit] = true; vykresli();
      notifikace('Trénink ' + kdyDen(udalost(d.zrusit)) + ' je ZRUŠEN.'); return;
    }
    if (d.obnovit) {
      delete stav.zruseno[d.obnovit]; vykresli();
      notifikace('Trénink ' + kdyDen(udalost(d.obnovit)) + ' se KONÁ — byl obnoven.'); return;
    }
    if (d.zpetTermin) {
      delete stav.prelozeno[d.zpetTermin]; stav.odp[d.zpetTermin] = {}; vykresli();
      hlaska('Vrácen původní termín — hráči dostali upozornění'); return;
    }
    if (d.pripomenout) {
      hlaska('Připomínka odeslána (upozornění v mobilu + e-mail)');
      setTimeout(function () { notifikace('Připomínka: potvrď prosím, jestli můžeš hrát zápas.'); }, 900); return;
    }
    if (d.pozadat) {
      u = udalost(d.pozadat); stav.nahradnici[u.id] = true;
      nahradniciTymu(u.tym).forEach(function (j) {   // vymyšlené odpovědi náhradníků
        if (j !== ja() && !stav.odp[u.id][j]) { var r = hash(u.id + j) % 4; if (r < 3) stav.odp[u.id][j] = r < 2 ? 'ano' : 'ne'; }
      });
      vykresli(); hlaska('Náhradníci dostali upozornění');
      setTimeout(function () { notifikace('Tým ' + u.tym + ' prosí o výpomoc: ' + kdyDen(u) + ' ' + kdyCas(u) + ' (' + u.souper + ')'); }, 900);
      return;
    }
    if (d.potvrdit) {
      var s = stav.sestavy[d.potvrdit] || { hraci: [] };
      if (s.hraci.length !== 4) { hlaska('Vyberte přesně 4 hráče (vybráno ' + s.hraci.length + ')'); return; }
      s.potvrzena = true; stav.sestavy[d.potvrdit] = s; u = udalost(d.potvrdit);
      vykresli(); hlaska('Sestava potvrzena, hráči dostali upozornění');
      setTimeout(function () { notifikace('Sestava na zápas ' + kdyDen(u) + ' ' + kdyCas(u) + ' (' + u.souper + ') je potvrzená.'); }, 900);
      return;
    }
    if (d.pozvat) {
      var inp = b.previousElementSibling;
      if (!inp.value || !inp.checkValidity()) { hlaska('Vyplňte e-mail hráče'); inp.focus(); return; }
      stav.clenove[d.pozvat].ucet = true; vykresli();
      hlaska('Pozvánka odeslána — hráč si nastaví heslo z e-mailu'); return;
    }
    if (d.wa) {
      a = stav.ankety.filter(function (x) { return x.id === d.wa; })[0]; u = udalost(d.wa);
      var text = a ? '📊 Anketa: ' + a.otazka + ' — hlasujte tady: '
        : '🏓 Zápas ' + u.tym + ' ' + kdyDen(u) + ' ' + kdyCas(u) + ' (' + u.souper + ') — potvrďte, jestli můžete hrát: ';
      window.open('https://wa.me/?text=' + encodeURIComponent(text + location.href), '_blank', 'noopener');
    }
  });
  $app.addEventListener('change', function (e) {
    var t = e.target, d = t.dataset || {};
    if (d.sestava) {
      var s = stav.sestavy[d.sestava] || (stav.sestavy[d.sestava] = { hraci: [], potvrzena: false });
      var i = s.hraci.indexOf(t.value);
      if (t.checked && i < 0) s.hraci.push(t.value);
      if (!t.checked && i >= 0) s.hraci.splice(i, 1);
      var info = document.getElementById('sestava-info');
      if (info) info.textContent = 'Vybráno ' + s.hraci.length + ' ze 4.' + (s.hraci.length > 4 ? ' To je moc.' : '');
      return;
    }
    if (d.kapitan !== undefined) { stav.kapitani[d.kapitan] = t.value || null; vykresli(); hlaska('Kapitán týmu ' + d.kapitan + ' uložen'); return; }
    if (d.roleClena) { stav.clenove[d.roleClena].role = t.value; vykresli(); hlaska('Role uložena'); return; }
    if (d.domov) { stav.clenove[d.domov].domov = t.value; vykresli(); hlaska('Domovský tým uložen'); }
  });
  $app.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.id === 'login') {
      stav.prihlasen = true; vykresli();
      setTimeout(function () { notifikace('Nový zápas: Tým B, Pá 15. 1. 17:30 proti Sokol Ropice. Můžeš hrát?'); }, 1200);
      return;
    }
    if (e.target.id === 'prelozit') {
      var fp = e.target, id = fp.dataset.id, uu = udalost(id), den = denZData(fp.datum.value);
      stav.prelozeno[id] = { den: den, cas: fp.cas.value, duvod: fp.duvod.value.trim(), poradi: datumPoradi(den) };
      stav.odp[id] = {};                       // nový termín: všichni odpovídají znovu
      if (stav.sestavy[id]) stav.sestavy[id].potvrzena = false;
      vykresli(); hlaska('Zápas přeložen — hráči dostali upozornění');
      setTimeout(function () { notifikace('Zápas ' + uu.tym + ' (' + uu.souper + ') PŘELOŽEN na ' + den + ' ' + fp.cas.value + '. Můžeš hrát?'); }, 900);
      return;
    }
    if (e.target.id === 'nova-anketa') {
      var f = e.target, m = [f.m1.value, f.m2.value, f.m3.value].map(function (x) { return x.trim(); }).filter(Boolean);
      stav.ankety.unshift({ id: 'a' + Date.now(), otazka: f.otazka.value.trim(), vice: f.vice.checked, uzavre: 'za 7 dní',
        autor: ja(), pro: f.pro.value, moznosti: m, hlasy: m.map(function () { return []; }) });
      vykresli(); hlaska('Anketa zveřejněna');
      setTimeout(function () { notifikace('Nová anketa: ' + stav.ankety[0].otazka); }, 900);
    }
  });

  // přepínač pohledu a reset ve žlutém pruhu
  document.querySelectorAll('.uk-role [data-role]').forEach(function (b) {
    b.addEventListener('click', function () {
      stav.persona = b.dataset.role; stav.prihlasen = true; stav.detail = null;
      // v ukázce: Honza je buď „jen člen“, nebo admin
      stav.clenove['Šulák Jan'].role = stav.persona === 'clen' ? 'clen' : 'admin';
      vykresli(); window.scrollTo(0, 0);
      hlaska('Teď se díváte jako: ' + POHLEDY[stav.persona].popis + ' (' + kratce(ja()) + ')');
    });
  });
  document.getElementById('uk-reset').addEventListener('click', function () {
    stav = vychoziStav(); vykresli(); window.scrollTo(0, 0);
  });

  vykresli();
})();
