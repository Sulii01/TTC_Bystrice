// TTC Bystřice — KLIKACÍ UKÁZKA členské sekce (clenove-ukazka.html).
// Jen návrh k předvedení: data jsou vymyšlená (zápasy odpovídají rozpisu), nic se neukládá
// a nikam neodesílá — vše žije jen v paměti stránky. Při skutečném zavedení by účty,
// odpovědi a ankety byly v Supabase (jako aktuality) a ankety na zápasy by vznikaly z rozpisu.
(function () {
  var $app = document.getElementById('app');
  var JA = 'Šulák Jan';

  // „domovský“ tým hráče (pro ukázku)
  var TYMY = {
    A: ['Šedivý Radek', 'Adamczyk Martin', 'Wawreczka Česlav', 'Sýkora Pavel', 'Matloch Tadeusz'],
    B: ['Bruk Tomáš', 'Šedivý Milan', 'Kolodziej Česlav', 'Telecký Jaroslav', 'Szopa Richard', 'Šulák Jan'],
    C: ['Buda Boleslav', 'Marosz Daniel', 'Chrapek Jan', 'Blahoňovský Marek', 'Stonavský Luděk', 'Marosz Milan'],
    D: ['Lisztwan Leszek', 'Paszek Česlav', 'Ott Jiří Domink', 'Bojko Dominik', 'Ebr Robert', 'Ebr Alexandr', 'Raszka Matěj']
  };
  var NIZSI = { A: 'B', B: 'C', C: 'D', D: null };
  var VSICHNI = [].concat(TYMY.A, TYMY.B, TYMY.C, TYMY.D);
  var SOUTEZ = { A: 'Okresní přebor', B: 'OS 1. třídy', C: 'OS 4. třídy', D: 'OS 5. třídy' };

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
  function datumPoradi(d) {   // „Pá 8. 1.“ -> číslo pro řazení (prosinec 2026 před lednem 2027)
    var m = /(\d+)\. (\d+)\./.exec(d); var den = +m[1], mes = +m[2];
    return (mes === 12 ? 0 : mes * 100) + den;
  }

  // vymyšlené odpovědi ostatních (deterministicky, ať je ukázka pokaždé stejná)
  function hash(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h; }
  function vychoziOdpoved(id, jmeno, trenink) {
    var r = hash(id + jmeno) % 10;
    if (trenink) return r < 5 ? 'ano' : r < 7 ? 'ne' : null;
    return r < 5 ? 'ano' : r < 6 ? 'mozna' : r < 8 ? 'ne' : null;
  }

  var stav;
  function vychoziStav() {
    var odp = {};
    ZAPASY.concat(TRENINKY).forEach(function (u) {
      odp[u.id] = {};
      pozvani(u).forEach(function (j) {
        if (j === JA) return;
        var o = vychoziOdpoved(u.id, j, u.druh === 'trenink');
        if (o) odp[u.id][j] = o;
      });
    });
    odp.t0[JA] = 'ano'; odp.t2[JA] = 'ano';   // na pár věcí už „já“ odpověděl
    return {
      prihlasen: false, role: 'clen', pohled: 'prehled', detail: null,
      odp: odp, sestavy: {}, zruseno: {},
      ankety: [
        { id: 'a0', otazka: 'Kdy uděláme vánoční posezení?', vice: true, uzavre: 'Čt 17. 12. 20:00', autor: 'Bruk Tomáš', pro: 'všichni',
          moznosti: ['Pá 18. 12. od 18:00', 'So 19. 12. od 17:00', 'Ne 27. 12. od 16:00'],
          hlasy: [['Bruk Tomáš', 'Buda Boleslav', 'Ebr Robert', 'Ebr Alexandr', 'Szopa Richard', 'Paszek Česlav', 'Raszka Matěj'],
                  ['Telecký Jaroslav', 'Sýkora Pavel', 'Chrapek Jan'],
                  ['Adamczyk Martin', 'Šedivý Radek', 'Marosz Milan', 'Bojko Dominik', 'Lisztwan Leszek']] },
        { id: 'a1', otazka: 'Objednáme nové klubové dresy?', vice: false, uzavre: 'Ne 10. 1.', autor: 'Bruk Tomáš', pro: 'všichni',
          moznosti: ['Ano — černo-žluté jako logo', 'Ano — jiná barva', 'Ne, staré stačí'],
          hlasy: [['Šedivý Milan', 'Kolodziej Česlav', 'Ott Jiří Domink', 'Stonavský Luděk', 'Marosz Daniel', 'Wawreczka Česlav'],
                  ['Matloch Tadeusz', 'Blahoňovský Marek'], ['Sýkora Pavel']] }
      ]
    };
  }
  stav = vychoziStav();

  function pozvani(u) {
    if (u.druh === 'trenink') return VSICHNI;
    return TYMY[u.tym].concat(NIZSI[u.tym] ? TYMY[NIZSI[u.tym]] : []);
  }
  function jsemPozvan(u) { return u.druh === 'trenink' || TYMY[u.tym].indexOf(JA) >= 0; }
  function mojeUdalosti() {
    return ZAPASY.filter(jsemPozvan).concat(TRENINKY).sort(function (a, b) { return a.poradi - b.poradi; });
  }
  function zruseno(u) { return u.zruseno || stav.zruseno[u.id]; }
  function cekajici() {
    return mojeUdalosti().filter(function (u) { return !zruseno(u) && !stav.odp[u.id][JA]; }).length +
      stav.ankety.filter(function (a) { return !a.hlasy.some(function (h) { return h.indexOf(JA) >= 0; }); }).length;
  }
  function kapitanTymu(u) { return stav.role === 'kapitan' && u.druh === 'zapas' && u.tym === 'B'; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function kratce(j) { var p = j.split(' '); return p[1] + ' ' + p[0]; }   // „Šulák Jan“ -> „Jan Šulák“

  // ---------- drobnosti: upozornění a hlášky ----------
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

  // ---------- vykreslení ----------
  function nazevUdalosti(u) {
    if (u.druh === 'trenink') return 'Trénink' + (u.pozn ? ' — ' + u.pozn : '');
    return u.doma ? 'TTC Bystřice ' + (u.tym === 'A' ? '' : u.tym + ' ') + '– ' + u.souper : u.souper + ' – TTC Bystřice ' + (u.tym === 'A' ? '' : u.tym);
  }
  function souhrn(u) {
    var o = stav.odp[u.id], c = { ano: 0, mozna: 0, ne: 0 }, nic = 0;
    var kdo = u.druh === 'trenink' ? VSICHNI : TYMY[u.tym];
    kdo.forEach(function (j) { if (o[j]) c[o[j]]++; else nic++; });
    return c.ano + '× ' + (u.druh === 'trenink' ? 'přijde' : 'může') + ' · ' +
      (u.druh === 'trenink' ? '' : c.mozna + '× možná · ') + c.ne + '× ne · ' + nic + ' neodpověděl' + (nic === 1 ? '' : 'i');
  }
  function kartaUdalosti(u) {
    var moje = stav.odp[u.id][JA], zrus = zruseno(u);
    var s = stav.sestavy[u.id], hrajeHtml = '';
    if (u.druh === 'zapas' && s && s.potvrzena && TYMY[u.tym].indexOf(JA) >= 0) {
      hrajeHtml = s.hraci.indexOf(JA) >= 0 ? '<span class="cl-hraje cl-hraje--ano">✓ Hraješ — sestava potvrzena</span>'
        : '<span class="cl-hraje cl-hraje--ne">Tentokrát nehraješ</span>';
    }
    var volby = u.druh === 'trenink' ? [['ano', '✓ Přijdu'], ['ne', '✗ Nepřijdu']] : [['ano', '✓ Můžu'], ['mozna', '? Možná'], ['ne', '✗ Nemůžu']];
    return '<div class="cl-karta' + (!moje && !zrus ? ' is-ceka' : '') + (zrus ? ' is-zruseno' : '') + '">' +
      '<div class="cl-meta">' + (u.druh === 'trenink' ? '💪 Trénink' : '🏓 Zápas · <b>Tým ' + u.tym + '</b> · ' + SOUTEZ[u.tym]) + '</div>' +
      '<p class="cl-nadpis">' + esc(u.den) + ' ' + u.cas + (u.druh === 'zapas' ? ' · ' + (u.doma ? 'doma' : 'venku') : '') + '</p>' +
      '<p class="cl-pod">' + esc(nazevUdalosti(u)) + (u.druh === 'trenink' ? ' · herna ZŠ Bystřice' : '') + '</p>' +
      (zrus ? '<p class="cl-otazka"><strong>Zrušeno</strong> — trénink nebude.</p>' :
        hrajeHtml +
        '<p class="cl-otazka">' + (u.druh === 'trenink' ? 'Přijdeš?' : 'Můžeš hrát?') + '</p>' +
        '<div class="cl-volby">' + volby.map(function (v) {
          return '<button type="button" class="cl-volba' + (moje === v[0] ? ' is-' + v[0] : '') + '" data-odp="' + u.id + '|' + v[0] + '">' + v[1] + '</button>';
        }).join('') + '</div>' +
        '<div class="cl-souhrn"><span>' + souhrn(u) + '</span><button type="button" class="cl-odkaz" data-detail="' + u.id + '">' +
        (kapitanTymu(u) ? 'Sestava a kdo může →' : 'Kdo přijde →') + '</button></div>') +
      '</div>';
  }
  function kartaAnkety(a) {
    var celkem = a.hlasy.reduce(function (n, h) { return n + h.length; }, 0) || 1;
    var hlasoval = a.hlasy.some(function (h) { return h.indexOf(JA) >= 0; });
    return '<div class="cl-karta' + (hlasoval ? '' : ' is-ceka') + '">' +
      '<div class="cl-meta">📊 Anketa · ' + esc(a.pro) + ' · uzavře se ' + esc(a.uzavre) + '</div>' +
      '<p class="cl-nadpis">' + esc(a.otazka) + '</p>' +
      '<p class="cl-pod">' + (a.vice ? 'Můžeš vybrat víc možností.' : 'Vyber jednu možnost.') + ' Založil(a): ' + esc(kratce(a.autor)) + '</p>' +
      a.moznosti.map(function (m, i) {
        var moje = a.hlasy[i].indexOf(JA) >= 0;
        return '<button type="button" class="cl-moznost' + (moje ? ' is-moje' : '') + '" data-hlas="' + a.id + '|' + i + '" title="' + esc(a.hlasy[i].map(kratce).join(', ')) + '">' +
          '<span class="bar" style="width:' + Math.round(a.hlasy[i].length / celkem * 100) + '%"></span>' +
          '<span class="chk"></span><span>' + esc(m) + '</span><span class="n">' + a.hlasy[i].length + '</span></button>';
      }).join('') +
      '<div class="cl-souhrn"><span>Hlasovalo ' + new Set([].concat.apply([], a.hlasy)).size + ' členů</span>' +
      '<button type="button" class="cl-odkaz" data-wa="' + a.id + '">Sdílet do WhatsAppu</button></div></div>';
  }

  function taby() {
    var n = cekajici();
    var t = [['prehled', 'Přehled' + (n ? '<span class="cl-badge">' + n + '</span>' : '')], ['zapasy', 'Zápasy'], ['treninky', 'Tréninky'], ['ankety', 'Ankety']];
    return '<div class="cl-taby">' + t.map(function (x) {
      return '<button type="button" data-pohled="' + x[0] + '"' + (stav.pohled === x[0] && !stav.detail ? ' class="is-active"' : '') + '>' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  function prehled() {
    var vse = mojeUdalosti().filter(function (u) { return !zruseno(u); });
    var ceka = vse.filter(function (u) { return !stav.odp[u.id][JA]; });
    var ankety = stav.ankety.filter(function (a) { return !a.hlasy.some(function (h) { return h.indexOf(JA) >= 0; }); });
    var hotovo = vse.filter(function (u) { return stav.odp[u.id][JA]; });
    var slovo = { ano: '✓ ano', mozna: '? možná', ne: '✗ ne' };
    return '<p class="cl-pod" style="margin-top:-6px">Tady najdeš všechno, na co je potřeba odpovědět. Odpověď jde kdykoliv změnit.</p>' +
      '<h3 class="cl-h">Čeká na tvou odpověď (' + (ceka.length + ankety.length) + ')</h3>' +
      (ceka.length + ankety.length ? ceka.slice(0, 4).map(kartaUdalosti).join('') + ankety.map(kartaAnkety).join('') +
        (ceka.length > 4 ? '<p class="cl-pod">…a dalších ' + (ceka.length - 4) + ' v záložkách Zápasy a Tréninky.</p>' : '')
        : '<div class="cl-karta"><p class="cl-nadpis">✓ Vše máš zodpovězeno</p><p class="cl-pod" style="margin:0">Až přibude zápas nebo anketa, uvidíš ji tady (a přijde ti upozornění).</p></div>') +
      (hotovo.length ? '<h3 class="cl-h">Už odpovězeno</h3><div class="cl-karta">' + hotovo.map(function (u) {
        return '<div class="cl-radek"><span>' + esc(u.den) + ' · ' + (u.druh === 'trenink' ? 'Trénink' : 'Zápas ' + u.tym + ' – ' + esc(u.souper)) + '</span>' +
          '<span>' + slovo[stav.odp[u.id][JA]] + ' · <button type="button" class="cl-odkaz" data-zmenit="' + u.id + '">změnit</button></span></div>';
      }).join('') + '</div>' : '');
  }

  function seznamZapasu() {
    var moje = ZAPASY.filter(jsemPozvan), ostatni = ZAPASY.filter(function (u) { return !jsemPozvan(u); });
    return '<p class="cl-pod" style="margin-top:-6px">Ankety na zápasy vznikají samy z rozpisu ze STIS — nikdo je nemusí zakládat.</p>' +
      '<h3 class="cl-h">Tvůj tým (B)</h3>' + moje.map(kartaUdalosti).join('') +
      '<h3 class="cl-h">Ostatní týmy</h3><div class="cl-karta">' + ostatni.map(function (u) {
        return '<div class="cl-radek"><span><b style="color:var(--yellow)">' + u.tym + '</b> · ' + esc(u.den) + ' ' + u.cas + ' · ' + esc(u.souper) + '</span>' +
          '<span><button type="button" class="cl-odkaz" data-detail="' + u.id + '">kdo může →</button></span></div>';
      }).join('') + '</div>';
  }

  function seznamTreninku() {
    return '<p class="cl-pod" style="margin-top:-6px">Tréninky se zakládají samy podle rozvrhu (út a čt 18:00). Správce může trénink zrušit nebo připsat poznámku.</p>' +
      TRENINKY.map(function (u) {
        var html = kartaUdalosti(u);
        if (stav.role === 'kapitan' && !zruseno(u)) {
          html = html.replace(/<\/div>$/, '<div class="cl-akce"><button type="button" class="btn btn--sm btn--ghost" data-zrusit="' + u.id + '">Zrušit trénink</button></div></div>');
        }
        return html;
      }).join('');
  }

  function seznamAnket() {
    return (stav.role === 'kapitan'
      ? '<form class="cl-karta cl-form" id="nova-anketa"><p class="cl-nadpis" style="margin-bottom:12px">Nová anketa</p>' +
        '<label>Otázka<input type="text" name="otazka" required maxlength="120" placeholder="např. Jedeme na turnaj do Třince?"></label>' +
        '<label>Možnost 1<input type="text" name="m1" required placeholder="Ano"></label>' +
        '<label>Možnost 2<input type="text" name="m2" required placeholder="Ne"></label>' +
        '<label>Možnost 3 (nepovinná)<input type="text" name="m3"></label>' +
        '<label>Pro koho<select name="pro"><option>všichni</option><option>Tým A</option><option>Tým B</option><option>Tým C</option><option>Tým D</option></select></label>' +
        '<label class="chk-radek"><input type="checkbox" name="vice"> Lze vybrat víc možností</label>' +
        '<div class="cl-akce"><button type="submit" class="btn btn--sm">Zveřejnit a upozornit členy</button></div></form>'
      : '<p class="cl-pod" style="margin-top:-6px">Ankety zakládají kapitáni a správce (v ukázce přepněte nahoře na „Kapitán týmu B“).</p>') +
      stav.ankety.map(kartaAnkety).join('');
  }

  function detail(u) {
    var o = stav.odp[u.id], kap = kapitanTymu(u);
    var skup = { ano: [], mozna: [], ne: [], nic: [] };
    var domaci = u.druh === 'trenink' ? VSICHNI : TYMY[u.tym];
    domaci.forEach(function (j) { skup[o[j] || 'nic'].push(j); });
    var nahr = u.druh === 'zapas' && NIZSI[u.tym] ? TYMY[NIZSI[u.tym]].filter(function (j) { return o[j] === 'ano'; }) : [];
    var sloupec = function (nadpis, l) {
      return '<div><h4>' + nadpis + ' (' + l.length + ')</h4><ul>' + (l.length ? l.map(function (j) { return '<li>' + esc(kratce(j)) + '</li>'; }).join('') : '<li style="color:var(--grey-dark)">—</li>') + '</ul></div>';
    };
    var html = '<button type="button" class="cl-zpet" data-pohled="' + stav.pohled + '">← Zpět</button>' + kartaUdalosti(u).replace(/<div class="cl-souhrn">[\s\S]*?<\/button><\/div>/, '') +
      '<div class="cl-karta"><div class="cl-sloupce">' +
      sloupec(u.druh === 'trenink' ? 'Přijdou' : 'Můžou hrát', skup.ano) +
      (u.druh === 'zapas' ? sloupec('Možná', skup.mozna) : '') + sloupec(u.druh === 'trenink' ? 'Nepřijdou' : 'Nemůžou', skup.ne) +
      sloupec('Neodpověděli', skup.nic) + '</div>' +
      (kap && skup.nic.length ? '<div class="cl-akce"><button type="button" class="btn btn--sm btn--ghost" data-pripomenout="' + u.id + '">🔔 Připomenout těm, kdo neodpověděli (' + skup.nic.length + ')</button></div>' : '') +
      '</div>';
    if (u.druh === 'zapas') {
      var s = stav.sestavy[u.id] || { hraci: [], potvrzena: false };
      if (kap) {
        var kandidati = skup.ano.concat(skup.mozna).concat(nahr);
        html += '<h3 class="cl-h">Sestava (vybírá kapitán — 4 hráči)</h3><div class="cl-karta cl-sestava">' +
          kandidati.map(function (j) {
            var poz = nahr.indexOf(j) >= 0 ? 'náhradník z týmu ' + NIZSI[u.tym] : o[j] === 'mozna' ? 'možná' : 'může';
            return '<label><input type="checkbox" data-sestava="' + u.id + '" value="' + esc(j) + '"' + (s.hraci.indexOf(j) >= 0 ? ' checked' : '') + '> ' +
              esc(kratce(j)) + '<small>' + poz + '</small></label>';
          }).join('') +
          '<div class="cl-akce"><button type="button" class="btn btn--sm" data-potvrdit="' + u.id + '">' + (s.potvrzena ? 'Uložit změnu sestavy' : 'Potvrdit sestavu a dát vědět hráčům') + '</button>' +
          '<button type="button" class="btn btn--sm btn--ghost" data-wa="' + u.id + '">Sdílet do WhatsAppu</button></div>' +
          '<p class="cl-pod" id="sestava-info" style="margin:10px 0 0">Vybráno ' + s.hraci.length + ' ze 4.</p></div>';
      } else if (s.potvrzena) {
        html += '<h3 class="cl-h">Sestava</h3><div class="cl-karta">' + s.hraci.map(function (j) { return '<div class="cl-radek"><span>' + esc(kratce(j)) + '</span><span>hraje</span></div>'; }).join('') + '</div>';
      } else {
        html += '<p class="cl-pod">Sestavu zatím kapitán nepotvrdil' + (u.tym === 'B' ? ' (v ukázce přepněte nahoře na „Kapitán týmu B“).' : '.') + '</p>';
      }
      if (nahr.length && !kap) html += '<p class="cl-pod">Vypomoct z týmu ' + NIZSI[u.tym] + ' může: ' + nahr.map(kratce).map(esc).join(', ') + '</p>';
    }
    return html;
  }

  function prihlaseni() {
    return '<div class="cl-login cl-karta"><h1 style="font-size:1.8rem">Pro členy</h1>' +
      '<p class="cl-pod">Přihlaste se svým účtem. Účet vám založí správce oddílu (pozvánkou na e-mail). Na svém mobilu zůstanete přihlášeni.</p>' +
      '<form id="login"><label>E-mail<input type="email" value="jan.sulak@example.cz" required></label>' +
      '<label>Heslo<input type="password" value="ukazka123" required></label>' +
      '<button type="submit" class="btn" style="width:100%">Přihlásit se</button></form>' +
      '<p class="cl-pod" style="margin:12px 0 0;font-size:.8rem">V ukázce stačí kliknout — údaje jsou předvyplněné a nikam se neposílají.</p></div>';
  }

  function vykresli() {
    if (!stav.prihlasen) { $app.innerHTML = prihlaseni(); return; }
    var obsah;
    if (stav.detail) {
      obsah = detail(ZAPASY.concat(TRENINKY).filter(function (u) { return u.id === stav.detail; })[0]);
    } else {
      obsah = { prehled: prehled, zapasy: seznamZapasu, treninky: seznamTreninku, ankety: seznamAnket }[stav.pohled]();
    }
    $app.innerHTML = '<div class="cl-hlava"><h1>Ahoj, Honzo 👋</h1>' +
      '<span class="tag">' + (stav.role === 'kapitan' ? 'Kapitán · Tým B' : 'Člen · Tým B') + '</span></div>' + taby() + obsah;
  }

  // ---------- kliknutí ----------
  $app.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var d = b.dataset, u, a;
    if (d.pohled) { stav.pohled = d.pohled; stav.detail = null; vykresli(); window.scrollTo(0, 0); return; }
    if (d.detail || d.zmenit) { stav.detail = d.detail || d.zmenit; vykresli(); window.scrollTo(0, 0); return; }
    if (d.odp) {
      var p = d.odp.split('|');
      if (stav.odp[p[0]][JA] === p[1]) delete stav.odp[p[0]][JA]; else stav.odp[p[0]][JA] = p[1];
      hlaska(stav.odp[p[0]][JA] ? 'Odpověď uložena ✓' : 'Odpověď zrušena');
      vykresli(); return;
    }
    if (d.hlas) {
      var q = d.hlas.split('|'); a = stav.ankety.filter(function (x) { return x.id === q[0]; })[0];
      var i = +q[1], uz = a.hlasy[i].indexOf(JA) >= 0;
      if (!a.vice) a.hlasy.forEach(function (h) { var k = h.indexOf(JA); if (k >= 0) h.splice(k, 1); });
      if (uz) { var k2 = a.hlasy[i].indexOf(JA); if (k2 >= 0) a.hlasy[i].splice(k2, 1); } else a.hlasy[i].push(JA);
      hlaska('Hlas uložen ✓'); vykresli(); return;
    }
    if (d.zrusit) {
      stav.zruseno[d.zrusit] = true; vykresli();
      u = TRENINKY.filter(function (x) { return x.id === d.zrusit; })[0];
      notifikace('Trénink ' + u.den + ' je ZRUŠEN.'); return;
    }
    if (d.pripomenout) {
      hlaska('Připomínka odeslána (upozornění v mobilu + e-mail)');
      setTimeout(function () { notifikace('Připomínka: potvrď prosím, jestli můžeš hrát zápas.'); }, 900); return;
    }
    if (d.potvrdit) {
      var s = stav.sestavy[d.potvrdit] || { hraci: [] };
      if (s.hraci.length !== 4) { hlaska('Vyberte přesně 4 hráče (vybráno ' + s.hraci.length + ')'); return; }
      s.potvrzena = true; stav.sestavy[d.potvrdit] = s;
      u = ZAPASY.filter(function (x) { return x.id === d.potvrdit; })[0];
      vykresli(); hlaska('Sestava potvrzena, hráči dostali upozornění');
      setTimeout(function () {
        notifikace(s.hraci.indexOf(JA) >= 0 ? 'Zápas ' + u.den + ' ' + u.cas + ' (' + u.souper + '): HRAJEŠ ✓' : 'Sestava na zápas ' + u.den + ' je potvrzená.');
      }, 900);
      return;
    }
    if (d.wa) {
      a = stav.ankety.filter(function (x) { return x.id === d.wa; })[0];
      u = ZAPASY.filter(function (x) { return x.id === d.wa; })[0];
      var text = a ? '📊 Anketa: ' + a.otazka + ' — hlasujte tady: '
        : '🏓 Zápas ' + u.tym + ' ' + u.den + ' ' + u.cas + ' (' + u.souper + ') — potvrďte, jestli můžete hrát: ';
      window.open('https://wa.me/?text=' + encodeURIComponent(text + location.href), '_blank', 'noopener');
    }
  });
  $app.addEventListener('change', function (e) {
    var id = e.target.dataset && e.target.dataset.sestava; if (!id) return;
    var s = stav.sestavy[id] || (stav.sestavy[id] = { hraci: [], potvrzena: false });
    var j = e.target.value, i = s.hraci.indexOf(j);
    if (e.target.checked && i < 0) s.hraci.push(j);
    if (!e.target.checked && i >= 0) s.hraci.splice(i, 1);
    var info = document.getElementById('sestava-info');
    if (info) info.textContent = 'Vybráno ' + s.hraci.length + ' ze 4.' + (s.hraci.length > 4 ? ' To je moc.' : '');
  });
  $app.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.id === 'login') {
      stav.prihlasen = true; vykresli();
      setTimeout(function () { notifikace('Nový zápas: Tým B, Pá 15. 1. 17:30 proti Sokol Ropice. Můžeš hrát?'); }, 1200);
      return;
    }
    if (e.target.id === 'nova-anketa') {
      var f = e.target, m = [f.m1.value, f.m2.value, f.m3.value].map(function (x) { return x.trim(); }).filter(Boolean);
      stav.ankety.unshift({ id: 'a' + Date.now(), otazka: f.otazka.value.trim(), vice: f.vice.checked, uzavre: 'za 7 dní',
        autor: JA, pro: f.pro.value, moznosti: m, hlasy: m.map(function () { return []; }) });
      vykresli(); hlaska('Anketa zveřejněna');
      setTimeout(function () { notifikace('Nová anketa: ' + stav.ankety[0].otazka); }, 900);
    }
  });

  // přepínač role a reset v žlutém pruhu
  document.querySelectorAll('.uk-role [data-role]').forEach(function (b) {
    b.addEventListener('click', function () {
      stav.role = b.dataset.role;
      document.querySelectorAll('.uk-role [data-role]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      if (!stav.prihlasen) stav.prihlasen = true;
      vykresli();
      hlaska(stav.role === 'kapitan' ? 'Teď vidíte web očima kapitána týmu B' : 'Teď vidíte web očima člena');
    });
  });
  document.getElementById('uk-reset').addEventListener('click', function () {
    stav = vychoziStav();
    document.querySelectorAll('.uk-role [data-role]').forEach(function (x) { x.classList.toggle('is-active', x.dataset.role === 'clen'); });
    vykresli(); window.scrollTo(0, 0);
  });

  vykresli();
})();
