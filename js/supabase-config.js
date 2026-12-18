// TTC Bystřice — připojení k Supabase (databáze aktualit a fotogalerie).
// Obě hodnoty jsou VEŘEJNÉ a patří do webu. Tajný klíč (sb_secret_…) sem nikdy nedávejte.
window.TTC_SUPABASE = {
  url: 'https://fptbjlorsntkhvxwipbk.supabase.co',
  key: 'sb_publishable_CSbr0yhY2wwplXYcohfMfQ_URL_W_e0',
  bucket: 'galerie',            // fotky fotogalerie
  bucketAktuality: 'aktuality'  // fotky u aktualit
};

// Přihlášení: běžně jen do zavření prohlížeče (sessionStorage). Kdo při přihlášení zaškrtne
// „Zůstat přihlášen“, zůstane přihlášený i po zavření (localStorage). Klíč „ttc-clenove…“.
(function () {
  var ZUSTAT = 'ttc-zustat-prihlasen';
  function zustat() { try { return localStorage.getItem(ZUSTAT) === '1'; } catch (e) { return false; } }
  window.ttcZustatPrihlasen = function (ano) {
    if (ano === undefined) return zustat();
    try { if (ano) localStorage.setItem(ZUSTAT, '1'); else localStorage.removeItem(ZUSTAT); } catch (e) { /* nic */ }
  };
  // bez „Zůstat přihlášen“ smazat starší trvalé přihlášení (z doby, kdy se pamatovalo vždy)
  if (!zustat()) {
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ttc-clenove') === 0) localStorage.removeItem(k); });
    } catch (e) { /* nic */ }
  }
  window.ttcUloziste = {
    getItem: function (k) { try { return (zustat() ? localStorage : sessionStorage).getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) {
      try { (zustat() ? localStorage : sessionStorage).setItem(k, v); (zustat() ? sessionStorage : localStorage).removeItem(k); } catch (e) { /* nic */ }
    },
    removeItem: function (k) {
      try { localStorage.removeItem(k); } catch (e) { /* nic */ }
      try { sessionStorage.removeItem(k); } catch (e) { /* nic */ }
    }
  };
})();
// zaškrtávátko pod heslem; nastaví se PŘED přihlášením, aby se relace uložila na správné místo
window.ttcZustatHtml = function () {
  return '<label class="chk-radek chk-zustat"><input type="checkbox" name="zustat"' + (window.ttcZustatPrihlasen() ? ' checked' : '') +
    '> Zůstat přihlášen i po zavření prohlížeče (jen na vlastním zařízení)</label>';
};

// Jeden společný klient pro Interní, Správu a Data ze STIS — přihlášení platí na všech třech stránkách.
window.ttcSupabase = function () {
  if (!window.__ttcSb && window.supabase) {
    window.__ttcSb = window.supabase.createClient(window.TTC_SUPABASE.url, window.TTC_SUPABASE.key, {
      auth: { storageKey: 'ttc-clenove', storage: window.ttcUloziste, persistSession: true, autoRefreshToken: true }
    });
  }
  return window.__ttcSb;
};
