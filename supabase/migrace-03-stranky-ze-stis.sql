-- =====================================================================
-- TTC Bystřice — úprava databáze: stránky nahrané ze STIS tlačítkem „Poslat na web TTC“
-- =====================================================================
-- Jak použít: Supabase → SQL Editor → New query → vložit celý soubor → Run.
-- Jde spustit i opakovaně.
--
-- STIS od listopadu 2026 nedovoluje automatické stahování. Admin/editor si proto stránku
-- STIS otevře ve svém prohlížeči a tlačítkem v oblíbených ji pošle sem. Automatická
-- aktualizace webu (GitHub Actions) si stránky odsud přečte a zpracuje je stejně
-- jako dřív, když je stahovala přímo ze STIS.

create table if not exists public.stis_stranky (
  klic      text primary key,                 -- druh a ID stránky, např. tabulka/6722, los/6722/66623, hrac/43941
  cesta     text not null,                    -- adresa stránky na STIS (pro kontrolu)
  obsah     text not null,                    -- původní HTML stránky, zkomprimované (gzip) a v base64
  velikost  integer,                          -- velikost původního HTML v bajtech
  ulozeno   timestamptz not null default now(),
  autor     uuid default auth.uid() references auth.users (id) on delete set null
);

alter table public.stis_stranky enable row level security;

-- číst smí každý (jde o veřejné stránky STIS; čte je automatická aktualizace webu)
drop policy if exists "stis stránky: čtení" on public.stis_stranky;
create policy "stis stránky: čtení" on public.stis_stranky
  for select to anon, authenticated using (true);

-- nahrávat a přepisovat smí admin i editor
drop policy if exists "stis stránky: přidání" on public.stis_stranky;
create policy "stis stránky: přidání" on public.stis_stranky
  for insert to authenticated
  with check (public.moje_role() in ('admin', 'editor'));

drop policy if exists "stis stránky: úprava" on public.stis_stranky;
create policy "stis stránky: úprava" on public.stis_stranky
  for update to authenticated
  using (public.moje_role() in ('admin', 'editor'))
  with check (public.moje_role() in ('admin', 'editor'));

drop policy if exists "stis stránky: smazání" on public.stis_stranky;
create policy "stis stránky: smazání" on public.stis_stranky
  for delete to authenticated
  using (public.moje_role() = 'admin');

grant select on public.stis_stranky to anon, authenticated;
grant insert, update, delete on public.stis_stranky to authenticated;
