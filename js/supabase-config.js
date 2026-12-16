// TTC Bystřice — připojení k Supabase (databáze aktualit a fotogalerie).
// Obě hodnoty jsou VEŘEJNÉ a patří do webu. Tajný klíč (sb_secret_…) sem nikdy nedávejte.
window.TTC_SUPABASE = {
  url: 'https://fptbjlorsntkhvxwipbk.supabase.co',
  key: 'sb_publishable_CSbr0yhY2wwplXYcohfMfQ_URL_W_e0',
  bucket: 'galerie',            // fotky fotogalerie
  bucketAktuality: 'aktuality'  // fotky u aktualit
};

// Jeden společný klient pro Interní, Správu a Data ze STIS — přihlášení platí na všech třech
// stránkách a na zařízení zůstane (localStorage pod klíčem „ttc-clenove“).
window.ttcSupabase = function () {
  if (!window.__ttcSb && window.supabase) {
    window.__ttcSb = window.supabase.createClient(window.TTC_SUPABASE.url, window.TTC_SUPABASE.key, {
      auth: { storageKey: 'ttc-clenove', persistSession: true, autoRefreshToken: true }
    });
  }
  return window.__ttcSb;
};
