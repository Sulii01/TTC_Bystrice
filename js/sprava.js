// TTC Bystřice — Správa (sprava.html): aktuality, fotogalerie; Členové vykresluje js/interni.js.
// Přihlášení je společné s Interní (window.ttcSupabase, zůstává na zařízení).
// Kdo smí co, hlídá databáze (pravidla v supabase/schema.sql); tady se jen
// skrývají tlačítka, na která přihlášený uživatel nemá právo.
(function () {
  var cfg = window.TTC_SUPABASE;
  var $ = function (id) { return document.getElementById(id); };

  if (!window.supabase || !cfg) {
    $('nacitani').textContent = 'Administraci se nepodařilo načíst (chybí připojení k internetu?). Zkuste stránku obnovit.';
    return;
  }

  var sb = window.ttcSupabase();
  var ja = null;        // { id, email, role: 'admin'/'editor'/null (aktuality, galerie), jmeno, role_seznam, ridi }
  var aktuality = [];   // načtené aktuality (pro úpravy)
  var upravujeId = null;
  var fotky = [];       // načtené fotky (pro filtr podle alba)
  var LETOS = new Date().getFullYear();

  // výběr roku: od založení oddílu (2007) do příštího roku, nejnovější nahoře
  function rokyOptions(vybrany) {
    var html = '';
    for (var r = LETOS + 1; r >= 2007; r--) {
      html += '<option value="' + r + '"' + (r === vybrany ? ' selected' : '') + '>' + r + '</option>';
    }
    return html;
  }
  document.querySelectorAll('select[data-roky]').forEach(function (sel) { sel.innerHTML = rokyOptions(LETOS); });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function zprava(id, text, ok) {
    var el = $(id);
    el.textContent = text || '';
    el.classList.toggle('is-ok', !!ok);
  }
  function smi(autor) { return ja && (ja.role === 'admin' || autor === ja.id); }
  function dnes() {
    var d = new Date();
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
  }
  function fotoUrl(cesta, bucket) {
    return sb.storage.from(bucket || cfg.bucket).getPublicUrl(cesta).data.publicUrl;
  }
  function cesky(err) {
    var m = (err && (err.message || err.error_description)) || String(err);
    if (/Invalid login credentials/i.test(m)) return 'Špatný e-mail nebo heslo.';
    if (/Email not confirmed/i.test(m)) return 'E-mail není potvrzený — požádejte správce, ať u účtu zapne „Auto Confirm“.';
    if (/row-level security|permission denied|violates row-level/i.test(m)) return 'Na tuto akci nemáte oprávnění.';
    if (/Password should be at least/i.test(m)) return 'Heslo je příliš krátké.';
    if (/same as the old password|should be different/i.test(m)) return 'Nové heslo musí být jiné než současné.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu.';
    return 'Chyba: ' + m;
  }

  // ---------- přihlášení / odhlášení ----------
  function ukaz(prihlasen) {
    $('nacitani').hidden = true;
    $('prihlaseni').hidden = prihlasen;
    $('panel').hidden = !prihlasen;
  }

  var POPIS_ROLE = { admin: 'admin', spravce: 'správce klubu', editor: 'editor' };
  function poPrihlaseni(user) {
    return Promise.all([
      sb.from('clenove').select('jmeno, role, schvaleno').eq('user_id', user.id).maybeSingle(),
      sb.rpc('moje_role')
    ]).then(function (v) {
      if (v[0].error) throw v[0].error;
      var c = v[0].data || {};
      var seznam = c.schvaleno ? (Array.isArray(c.role) ? c.role : (c.role && c.role !== 'clen' ? [c.role] : [])) : [];
      var obsahRole = v[1].data === 'admin' || v[1].data === 'editor' ? v[1].data : null;
      var ridi = seznam.indexOf('spravce') >= 0 || seznam.indexOf('admin') >= 0;
      if (!obsahRole && !ridi) {
        ukaz(false);
        $('prihlaseni').hidden = true;
        $('nacitani').hidden = false;
        $('nacitani').innerHTML = 'Tento účet nemá přístup do Správy (potřebuje roli editor, správce nebo admin). <a href="interni.html">Zpět do Interní</a>';
        return;
      }
      ja = { id: user.id, email: user.email, role: obsahRole, jmeno: c.jmeno || user.email, role_seznam: seznam, ridi: ridi };
      $('kdo').textContent = ja.jmeno;
      $('role').textContent = seznam.length ? seznam.map(function (r) { return POPIS_ROLE[r] || r; }).join(' · ') : (obsahRole || '');
      ukaz(true);
      // záložky podle rolí
      document.querySelectorAll('[data-obsah]').forEach(function (b) { b.hidden = !obsahRole; });
      $('tab-btn-clenove').hidden = !ridi;
      $('tab-btn-informace').hidden = !ridi;
      if (ridi) nactiInformace();
      // Data ze STIS jen admin (správce: aktuality, galerie, členové; editor: aktuality, galerie)
      var admin = seznam.indexOf('admin') >= 0 || (!seznam.length && obsahRole === 'admin');
      $('tab-btn-stis').hidden = !admin;
      if (!obsahRole) prepniZalozku('tab-clenove');
      if (obsahRole) {
        $('akt-form').elements.datum_text.value = dnes();
        nactiAktuality();
        nactiFotky();
      }
      if (location.hash === '#novy' && obsahRole) $('novy-volba').hidden = false;
      if (location.hash === '#clenove' && ridi) prepniZalozku('tab-clenove');
    });
  }

  sb.auth.getSession().then(function (res) {
    var s = res.data && res.data.session;
    if (s) poPrihlaseni(s.user).catch(function (e) { ukaz(false); zprava('login-msg', cesky(e)); });
    else ukaz(false);
  });

  $('zapomenute').addEventListener('click', function () {
    window.ttcZapomenuteHeslo($('login-form'), function (t, dobre) { zprava('login-msg', t, dobre); });
  });
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    zprava('login-msg', 'Přihlašuji…', true);
    sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.heslo.value })
      .then(function (res) {
        if (res.error) throw res.error;
        f.heslo.value = '';
        zprava('login-msg', '');
        return poPrihlaseni(res.data.user);
      })
      .catch(function (err) { zprava('login-msg', cesky(err)); });
  });

  // ---------- záložky ----------
  function prepniZalozku(id) {
    document.querySelectorAll('.admin__tab[data-tab]').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-tab') === id); });
    document.querySelectorAll('.admin__tabpanel').forEach(function (p) { p.hidden = p.id !== id; });
  }
  // „+ Nový příspěvek“: volba Aktualita / Fotky
  document.querySelectorAll('[data-novy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var id = b.getAttribute('data-novy');
      prepniZalozku(id);
      $('novy-volba').hidden = true;
      var f = id === 'tab-aktuality' ? $('akt-form') : $('foto-form');
      f.scrollIntoView({ behavior: 'smooth' });
      var prvni = f.querySelector('input[type=text], input[type=file]');
      if (prvni) setTimeout(function () { prvni.focus(); }, 300);
    });
  });
  window.addEventListener('hashchange', function () {
    if (location.hash === '#novy' && ja && ja.role) { $('novy-volba').hidden = false; window.scrollTo(0, 0); }
  });
  document.querySelectorAll('.admin__tab[data-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      prepniZalozku(btn.getAttribute('data-tab'));
    });
  });

  // ---------- Informace: sekce „Přijďte si zahrát“ (tabulka obsah_webu, klíč „prijdte“) ----------
  // výchozí obsah = to, co je napsané přímo v index.html
  var INFO_VYCHOZI = {
    herna: { nadpis: 'Herna', mapa: '', radky: [
      { nazev: 'Kde', hodnota: 'ZŠ Bystřice, Bystřice nad Olší' },
      { nazev: 'Stoly', hodnota: 'Donic, Waldner' },
      { nazev: 'Míčky', hodnota: 'Joola, plastové, bílé' }] },
    nabor: { nadpis: 'Staňte se součástí TTC Bystřice!',
      text: 'Máte zkušenosti se stolním tenisem, sportovní ambice a chuť být součástí našeho týmu? Rádi mezi námi přivítáme hráče a hráčky, kteří nám pomohou posílit naše družstva a společně posouvat klub dál.\n\n' +
        'Zároveň hledáme mladé sportovní talenty, kterým chceme vytvořit podmínky pro jejich rozvoj a budoucí sportovní růst.\n\n' +
        'Máte chuť růst společně s námi? Neváhejte mě kontaktovat. Těším se na setkání s vámi.',
      jmeno: 'Tomáš Bruk', funkce: 'předseda klubu TTC Bystřice', telefon: '+420 776 772 200', email: 'ttc.bystrice@seznam.cz' }
  };
  function radekInfo(r) {
    return '<div class="sprava-info__radek"><input type="text" data-info="nazev" maxlength="30" placeholder="např. Tréninky" value="' + esc(r.nazev || '') + '">' +
      '<input type="text" data-info="hodnota" maxlength="120" placeholder="např. St 18:00–20:00" value="' + esc(r.hodnota || '') + '">' +
      '<button type="button" class="btn btn--sm btn--danger" data-info-pryc title="Odebrat řádek">✕</button></div>';
  }
  function vyplnInformace(o) {
    var f = $('info-form'), h = o.herna || {}, n = o.nabor || {};
    f.herna_nadpis.value = h.nadpis || ''; f.mapa.value = h.mapa || '';
    $('info-radky').innerHTML = (h.radky || []).map(radekInfo).join('');
    f.nabor_nadpis.value = n.nadpis || ''; f.nabor_text.value = n.text || '';
    f.jmeno.value = n.jmeno || ''; f.funkce.value = n.funkce || ''; f.telefon.value = n.telefon || ''; f.email.value = n.email || '';
  }
  function nactiInformace() {
    sb.from('obsah_webu').select('hodnota').eq('klic', 'prijdte').maybeSingle().then(function (res) {
      if (res.error) { zprava('info-msg', /obsah_webu|schema cache/i.test(res.error.message) ? 'Úpravy textů ještě nejsou zapnuté — správce webu musí v Supabase spustit migraci 10.' : cesky(res.error)); vyplnInformace(INFO_VYCHOZI); return; }
      vyplnInformace(res.data ? res.data.hodnota : INFO_VYCHOZI);
    });
  }
  $('info-pridat').addEventListener('click', function () { $('info-radky').insertAdjacentHTML('beforeend', radekInfo({})); });
  $('info-radky').addEventListener('click', function (e) { if (e.target.closest('[data-info-pryc]')) e.target.closest('.sprava-info__radek').remove(); });
  $('info-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var radky = Array.prototype.map.call($('info-radky').querySelectorAll('.sprava-info__radek'), function (r) {
      return { nazev: r.querySelector('[data-info=nazev]').value.trim(), hodnota: r.querySelector('[data-info=hodnota]').value.trim() };
    }).filter(function (r) { return r.nazev || r.hodnota; });
    var hodnota = {
      herna: { nadpis: f.herna_nadpis.value.trim(), mapa: f.mapa.value.trim(), radky: radky },
      nabor: { nadpis: f.nabor_nadpis.value.trim(), text: f.nabor_text.value.trim(), jmeno: f.jmeno.value.trim(),
        funkce: f.funkce.value.trim(), telefon: f.telefon.value.trim(), email: f.email.value.trim() }
    };
    $('info-ulozit').disabled = true; zprava('info-msg', 'Ukládám…', true);
    sb.from('obsah_webu').upsert({ klic: 'prijdte', hodnota: hodnota, zmeneno: new Date().toISOString() }, { onConflict: 'klic' }).select()
      .then(function (res) {
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) throw new Error('permission denied');
        zprava('info-msg', 'Uloženo — na hlavní stránce už je nový text.', true);
      }).catch(function (err) {
        zprava('info-msg', /obsah_webu|schema cache/i.test(String(err && err.message)) ? 'Chybí migrace 10 v Supabase.' : cesky(err));
      }).then(function () { $('info-ulozit').disabled = false; });
  });

  // ---------- aktuality ----------
  function nactiAktuality() {
    sb.from('aktuality').select('*').order('pripnuto', { ascending: false }).order('vytvoreno', { ascending: false })
      .then(function (res) {
        if (res.error) throw res.error;
        aktuality = res.data;
        $('akt-seznam').innerHTML = aktuality.length ? aktuality.map(function (a) {
          var akce = smi(a.autor)
            ? '<button type="button" class="btn btn--sm btn--ghost" data-upravit="' + a.id + '">Upravit</button>' +
              '<button type="button" class="btn btn--sm btn--danger" data-smazat="' + a.id + '">Smazat</button>'
            : '<span class="admin__muted">jen autor / admin</span>';
          return '<div class="admin__item">' +
            '<div><span class="tag">' + esc(a.stitek) + '</span>' + (a.pripnuto ? ' <span class="tag tag--pin">Připnuto</span>' : '') +
            (fotkyAktuality(a).length ? ' <span class="tag tag--foto">' + slovoFotky(fotkyAktuality(a).length) + '</span>' : '') +
            '<strong class="admin__item-title">' + esc(a.nadpis) + '</strong>' +
            '<span class="admin__muted">' + esc(a.datum_text || '') + '</span></div>' +
            '<div class="admin__item-actions">' + akce + '</div></div>';
        }).join('') : '<p class="admin__muted">Zatím žádné aktuality.</p>';
      })
      .catch(function (err) { $('akt-seznam').innerHTML = '<p class="admin__msg">' + esc(cesky(err)) + '</p>'; });
  }

  // fotky aktuality: a.fotky (seznam, první = titulní); starší aktuality mají jen a.foto
  function slovoFotky(n) { return n === 1 ? 'Fotka' : n + (n < 5 ? ' fotky' : ' fotek'); }
  function fotkyAktuality(a) { return (a.fotky && a.fotky.length) ? a.fotky.slice() : (a.foto ? [a.foto] : []); }
  var ponechat = [];   // při úpravě: fotky, které zůstávají

  function vykresliNahled() {
    var el = $('akt-foto-nahled');
    el.hidden = !ponechat.length;
    el.innerHTML = ponechat.map(function (c, i) {
      return '<figure class="admin__fotka"><img src="' + fotoUrl(c, cfg.bucketAktuality) + '" alt="">' +
        (i === 0 ? '<span class="tag">titulní</span>' : '<button type="button" class="admin__fotka-titulni" data-titulni="' + i + '" title="Udělat titulní">★</button>') +
        '<button type="button" class="admin__fotka-pryc" data-pryc="' + i + '" title="Odebrat fotku">✕</button></figure>';
    }).join('');
  }
  $('akt-foto-nahled').addEventListener('click', function (e) {
    var t = e.target.getAttribute('data-titulni'), p = e.target.getAttribute('data-pryc');
    if (t !== null) { ponechat.unshift(ponechat.splice(+t, 1)[0]); vykresliNahled(); }
    if (p !== null) { ponechat.splice(+p, 1); vykresliNahled(); }
  });

  function resetAktForm() {
    var f = $('akt-form');
    f.reset();
    f.datum_text.value = dnes();
    upravujeId = null;
    ponechat = [];
    vykresliNahled();
    $('akt-form-nadpis').textContent = 'Nová aktualita';
    $('akt-ulozit').textContent = 'Zveřejnit';
    $('akt-zrusit').hidden = true;
  }
  $('akt-zrusit').addEventListener('click', function () { resetAktForm(); zprava('akt-msg', ''); });

  function novaCestaFotky() {
    return new Date().getFullYear() + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
  }

  $('akt-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var data = {
      nadpis: f.nadpis.value.trim(),
      stitek: f.stitek.value.trim() || 'Klub',
      datum_text: f.datum_text.value.trim() || null,
      text: f.text.value.trim(),
      pripnuto: f.pripnuto.checked
    };
    var B = cfg.bucketAktuality;
    var soubory = Array.prototype.slice.call(f.foto.files);
    var puvodni = upravujeId ? fotkyAktuality(aktuality.find(function (x) { return x.id === upravujeId; }) || {}) : [];
    var smazat = puvodni.filter(function (c) { return ponechat.indexOf(c) < 0; });
    var nove = [];
    $('akt-ulozit').disabled = true;

    // 1) nahrát nové fotky (postupně, ať to zvládne i slabší mobil)
    var krok = Promise.resolve();
    soubory.forEach(function (soubor, i) {
      krok = krok.then(function () {
        zprava('akt-msg', 'Nahrávám fotku ' + (i + 1) + ' z ' + soubory.length + '…', true);
        var cesta = novaCestaFotky();
        return zmensi(soubor).then(function (blob) {
          return sb.storage.from(B).upload(cesta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
        }).then(function (res) { if (res.error) throw res.error; nove.push(cesta); });
      });
    });
    // 2) odebrané fotky smazat dřív, než je záznam přestane uvádět (pravidlo pro editory to ověřuje podle záznamu)
    krok.then(function () {
      if (smazat.length) return sb.storage.from(B).remove(smazat);
    }).then(function () {
      zprava('akt-msg', 'Ukládám…', true);
      data.fotky = ponechat.concat(nove);
      data.foto = data.fotky[0] || null;
      return upravujeId
        ? sb.from('aktuality').update(data).eq('id', upravujeId).select()
        : sb.from('aktuality').insert(data).select();
    }).then(function (res) {
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error('permission denied');
      zprava('akt-msg', upravujeId ? 'Aktualita byla upravena.' : 'Aktualita je zveřejněná na webu.', true);
      resetAktForm();
      nactiAktuality();
    }).catch(function (err) {
      if (nove.length) sb.storage.from(B).remove(nove);   // nepovedené uložení: uklidit nové fotky
      zprava('akt-msg', /fotky/.test(String(err && err.message)) ? 'Databáze ještě nezná více fotek — správce webu musí spustit migraci 06.' : cesky(err));
    }).then(function () { $('akt-ulozit').disabled = false; });
  });

  $('akt-seznam').addEventListener('click', function (e) {
    var up = e.target.getAttribute('data-upravit');
    var sm = e.target.getAttribute('data-smazat');
    if (up) {
      var a = aktuality.find(function (x) { return String(x.id) === up; });
      var f = $('akt-form');
      f.nadpis.value = a.nadpis; f.stitek.value = a.stitek; f.datum_text.value = a.datum_text || '';
      f.text.value = a.text; f.pripnuto.checked = a.pripnuto;
      f.foto.value = '';
      ponechat = fotkyAktuality(a);
      vykresliNahled();
      upravujeId = a.id;
      $('akt-form-nadpis').textContent = 'Úprava aktuality';
      $('akt-ulozit').textContent = 'Uložit změny';
      $('akt-zrusit').hidden = false;
      zprava('akt-msg', '');
      f.scrollIntoView({ behavior: 'smooth' });
    }
    if (sm) {
      var b = aktuality.find(function (x) { return String(x.id) === sm; });
      if (!confirm('Opravdu smazat aktualitu „' + b.nadpis + '“?')) return;
      // nejdřív fotky (pravidlo pro editory je pozná podle záznamu), pak záznam
      var fb = fotkyAktuality(b);
      (fb.length ? sb.storage.from(cfg.bucketAktuality).remove(fb) : Promise.resolve()).then(function () {
        return sb.from('aktuality').delete().eq('id', sm).select();
      }).then(function (res) {
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) throw new Error('permission denied');
        if (String(upravujeId) === sm) resetAktForm();
        nactiAktuality();
      }).catch(function (err) { alert(cesky(err)); });
    }
  });

  // ---------- fotogalerie ----------
  function nactiFotky() {
    sb.from('galerie').select('*').order('rok', { ascending: false }).order('vytvoreno', { ascending: false })
      .then(function (res) {
        if (res.error) throw res.error;
        fotky = res.data;
        // filtr: jen roky, ve kterých nějaké fotky jsou
        var filtr = $('foto-filtr'), zvoleny = filtr.value;
        var roky = fotky.map(function (f) { return f.rok; }).filter(function (r, i, a) { return a.indexOf(r) === i; });
        filtr.innerHTML = '<option value="">Všechna alba</option>' + roky.map(function (r) {
          var n = fotky.filter(function (f) { return f.rok === r; }).length;
          return '<option value="' + r + '"' + (String(r) === zvoleny ? ' selected' : '') + '>' + r + ' (' + n + ')</option>';
        }).join('');
        vykresliFotky();
      })
      .catch(function (err) { $('foto-seznam').innerHTML = '<p class="admin__msg">' + esc(cesky(err)) + '</p>'; });
  }

  function vykresliFotky() {
    var zvoleny = $('foto-filtr').value;
    var vyber = fotky.filter(function (f) { return !zvoleny || String(f.rok) === zvoleny; });
    if (!vyber.length) {
      $('foto-seznam').innerHTML = '<p class="admin__muted">V galerii zatím nejsou žádné fotky.</p>';
      return;
    }
    // seskupit po albech (rocích)
    var html = '', rok = null;
    vyber.forEach(function (f) {
      if (f.rok !== rok) {
        if (rok !== null) html += '</div>';
        rok = f.rok;
        html += '<h3 class="admin__album">Album ' + rok + '</h3><div class="admin__photos">';
      }
      var muze = smi(f.autor);
      html += '<div class="admin__photo" data-id="' + f.id + '" data-cesta="' + esc(f.cesta) + '">' +
        '<img src="' + fotoUrl(f.cesta) + '" alt="" loading="lazy">' +
        '<input type="text" maxlength="120" value="' + esc(f.popisek || '') + '" placeholder="Bez popisku"' + (muze ? '' : ' disabled') + '>' +
        '<select class="admin__select"' + (muze ? '' : ' disabled') + ' aria-label="Album">' + rokyOptions(f.rok) + '</select>' +
        (muze ? '<div class="admin__row"><button type="button" class="btn btn--sm btn--ghost" data-popisek>Uložit</button>' +
                '<button type="button" class="btn btn--sm btn--danger" data-smazat-foto>Smazat</button></div>' : '') +
        '</div>';
    });
    $('foto-seznam').innerHTML = html + '</div>';
  }
  $('foto-filtr').addEventListener('change', vykresliFotky);

  // zmenší fotku na max. 1600 px a převede na JPEG
  function zmensi(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight;
        var k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('převod se nepovedl')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Soubor „' + file.name + '“ nejde otevřít jako obrázek (formát HEIC z iPhonu uložte jako JPG).'));
      };
      img.src = url;
    });
  }

  $('foto-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var soubory = Array.prototype.slice.call(f.soubory.files);
    var popisek = f.popisek.value.trim() || null;
    var rokAlba = parseInt(f.rok.value, 10);
    if (!soubory.length) return;
    $('foto-nahrat').disabled = true;
    var hotovo = 0, chyby = [];
    var d = new Date();
    var prefix = rokAlba + '/';

    soubory.reduce(function (p, file, i) {
      return p.then(function () {
        zprava('foto-msg', 'Nahrávám ' + (i + 1) + ' z ' + soubory.length + '…', true);
        var cesta = prefix + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        return zmensi(file)
          .then(function (blob) {
            return sb.storage.from(cfg.bucket).upload(cesta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
          })
          .then(function (res) {
            if (res.error) throw res.error;
            return sb.from('galerie').insert({ cesta: cesta, popisek: popisek, rok: rokAlba });
          })
          .then(function (res) {
            if (res.error) {
              sb.storage.from(cfg.bucket).remove([cesta]);
              throw res.error;
            }
            hotovo++;
          })
          .catch(function (err) { chyby.push(cesky(err)); });
      });
    }, Promise.resolve()).then(function () {
      $('foto-nahrat').disabled = false;
      f.reset();
      f.rok.value = rokAlba;   // rok nechat vybraný pro další dávku fotek
      zprava('foto-msg', (hotovo ? 'Nahráno fotek do alba ' + rokAlba + ': ' + hotovo + '. ' : '') + chyby.join(' '), !chyby.length);
      nactiFotky();
    });
  });

  $('foto-seznam').addEventListener('click', function (e) {
    var box = e.target.closest('.admin__photo');
    if (!box) return;
    var id = box.getAttribute('data-id'), cesta = box.getAttribute('data-cesta');
    if (e.target.hasAttribute('data-popisek')) {
      var popisek = box.querySelector('input').value.trim() || null;
      var novyRok = parseInt(box.querySelector('select').value, 10);
      sb.from('galerie').update({ popisek: popisek, rok: novyRok }).eq('id', id).select().then(function (res) {
        if (res.error) throw res.error;
        if (!res.data || !res.data.length) throw new Error('permission denied');
        var f = fotky.find(function (x) { return String(x.id) === id; });
        var presun = f && f.rok !== novyRok;
        if (presun) return nactiFotky();   // fotka se přesunula do jiného alba
        e.target.textContent = 'Uloženo ✓';
        setTimeout(function () { e.target.textContent = 'Uložit'; }, 1500);
      }).catch(function (err) { alert(cesky(err)); });
    }
    if (e.target.hasAttribute('data-smazat-foto')) {
      if (!confirm('Opravdu smazat tuto fotku?')) return;
      // nejdřív soubor (pravidlo pro editory ověřuje autora podle záznamu v tabulce), pak záznam
      sb.storage.from(cfg.bucket).remove([cesta]).then(function (res) {
        if (res.error) throw res.error;
        return sb.from('galerie').delete().eq('id', id).select();
      }).then(function (res) {
        if (res.error) throw res.error;
        nactiFotky();
      }).catch(function (err) { alert(cesky(err)); });
    }
  });
})();
