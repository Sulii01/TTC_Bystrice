// TTC Bystřice — hlavička Interní a Správy: vlevo logo (zpět na web), vpravo podle rolí
// „+ Nový příspěvek“ (editor/správce/admin), „Správa webu“, „Profil“ a „Odhlásit“.
// Role se berou z tabulky clenove (seznam rolí) a z funkce moje_role() (aktuality/galerie).
(function () {
  var sb = window.ttcSupabase && window.ttcSupabase();
  if (!sb) return;
  var $ = function (id) { return document.getElementById(id); };
  function zobraz(el, ano) { if (el) el.hidden = !ano; }

  function nastav(session) {
    if (!session || window.ttcObnovaHesla) { ['nav-novy', 'nav-sprava', 'nav-profil', 'nav-odhlasit', 'nav-interni'].forEach(function (id) { zobraz($(id), false); }); return; }
    Promise.all([
      sb.from('clenove').select('*').eq('user_id', session.user.id).maybeSingle(),
      sb.rpc('moje_role')
    ]).then(function (v) {
      var c = v[0].data || {}, role = Array.isArray(c.role) ? c.role : (c.role && c.role !== 'clen' ? [c.role] : []);
      if (!c.schvaleno) role = [];
      var obsah = v[1].data === 'admin' || v[1].data === 'editor';
      zobraz($('nav-novy'), obsah);
      zobraz($('nav-sprava'), obsah || role.indexOf('spravce') >= 0 || role.indexOf('admin') >= 0);
      zobraz($('nav-odhlasit'), true);
      zobraz($('nav-profil'), true);
      // do Interní hráč ze soupisky, správce/admin i člen mimo soupisky (tréninky, ankety) — editor mimo klub ne
      zobraz($('nav-interni'), !!c.schvaleno && (!!c.hrac_id || role.indexOf('spravce') >= 0 || role.indexOf('admin') >= 0 || role.indexOf('editor') < 0));
      // kolik lidí čeká na schválení (jen správce/admin; ostatním databáze nic nevrátí)
      if (role.indexOf('spravce') >= 0 || role.indexOf('admin') >= 0) {
        sb.from('clenove').select('user_id', { count: 'exact', head: true }).eq('schvaleno', false).then(function (r) {
          var el = $('nav-sprava'); if (!el || r.error) return;
          var b = el.querySelector('.cl-badge');
          if (!r.count) { if (b) b.remove(); return; }
          if (!b) { b = document.createElement('span'); b.className = 'cl-badge'; el.appendChild(b); }
          b.textContent = r.count; b.title = r.count + ' čeká na schválení';
        });
      }
    }).catch(function () { zobraz($('nav-odhlasit'), true); zobraz($('nav-profil'), true); });
  }
  sb.auth.getSession().then(function (r) { nastav(r.data && r.data.session); });
  sb.auth.onAuthStateChange(function (ev, session) {
    if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') nastav(session);
  });
  var odh = $('nav-odhlasit');
  if (odh) odh.addEventListener('click', function () {
    sb.auth.signOut().then(function () { location.href = 'interni.html'; });
  });
})();
