-- =====================================================================
-- Migrace 10: upravitelné texty webu (sekce „Přijďte si zahrát“)
-- =====================================================================
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné.
--
-- Tabulka obsah_webu: klíč → obsah (JSON). Čte každý návštěvník webu,
-- upravuje admin a správce klubu (Správa webu → Informace).
--   'prijdte' — karta Herna (řádky název/hodnota, adresa pro mapu) a karta náboru
--               (nadpis, text, jméno, funkce, telefon, e-mail)
-- Když v tabulce nic není, web ukazuje texty přímo z index.html.
-- =====================================================================

create table if not exists public.obsah_webu (
  klic    text primary key,
  hodnota jsonb not null,
  zmenil  uuid default auth.uid(),
  zmeneno timestamptz not null default now()
);

alter table public.obsah_webu enable row level security;

drop policy if exists "obsah webu: čtení" on public.obsah_webu;
create policy "obsah webu: čtení" on public.obsah_webu for select to anon, authenticated using (true);

drop policy if exists "obsah webu: zápis" on public.obsah_webu;
create policy "obsah webu: zápis" on public.obsah_webu for all to authenticated
  using (public.ridi_klub()) with check (public.ridi_klub());

grant select on public.obsah_webu to anon, authenticated;
grant insert, update, delete on public.obsah_webu to authenticated;
