// TTC Bystřice — připojení k Supabase (databáze aktualit a fotogalerie).
// Obě hodnoty jsou VEŘEJNÉ a patří do webu. Tajný klíč (sb_secret_…) sem nikdy nedávejte.
window.TTC_SUPABASE = {
  url: 'https://fptbjlorsntkhvxwipbk.supabase.co',
  key: 'sb_publishable_CSbr0yhY2wwplXYcohfMfQ_URL_W_e0',
  bucket: 'galerie',            // fotky fotogalerie
  bucketAktuality: 'aktuality'  // fotky u aktualit
};

// Přihlášení platí jen do zavření prohlížeče (sessionStorage, klíč „ttc-clenove“).
// Starší trvalé přihlášení z localStorage (i volba „Zůstat přihlášen“) se smaže.
try {
  Object.keys(localStorage).forEach(function (k) { if (k.indexOf('ttc-clenove') === 0 || k === 'ttc-zustat-prihlasen') localStorage.removeItem(k); });
} catch (e) { /* nic */ }
window.ttcUloziste = {
  getItem: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  setItem: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* nic */ } },
  removeItem: function (k) { try { sessionStorage.removeItem(k); } catch (e) { /* nic */ } }
};

// „Zapomenuté heslo?“ na Správě webu a v Datech ze STIS: odkaz z e-mailu otevře Interní, kde se nastaví nové heslo
window.ttcZapomenuteHeslo = function (form, zprava) {
  var em = (form.email.value || '').trim();
  if (!em) { zprava('Napište nahoře svůj e-mail a klikněte znovu na „Zapomenuté heslo?“.'); return; }
  var cil = location.origin + location.pathname.replace(/[^/]*$/, '') + 'interni.html';
  window.ttcSupabase().auth.resetPasswordForEmail(em, { redirectTo: cil }).then(function (r) {
    if (r.error) throw r.error;
    zprava('Poslali jsme vám e-mail s odkazem na nastavení nového hesla.', true);
  }).catch(function (err) { zprava('Nepovedlo se: ' + ((err && err.message) || err)); });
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
