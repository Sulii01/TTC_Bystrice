-- =====================================================================
-- Migrace 08: tréninky jako jednotlivé termíny (kalendář) místo pevného rozvrhu
-- =====================================================================
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné.
--
-- Každý trénink je jeden řádek (datum, od–do, místo, poznámka). Opakované tréninky
-- („týdně ve středu do 31. 3.“) se vytvoří najednou jako série (stejné `serie`), takže
-- jde smazat jeden trénink nebo celý zbytek série (např. pauza).
-- Odpovědi členů jsou v tabulce odpovedi pod klíčem 't:<id tréninku>'.
-- Pevný rozvrh (nastaveni.treninky) a treninky_zmeny se už nepoužívají.
-- =====================================================================

create table if not exists public.treninky (
  id        uuid primary key default gen_random_uuid(),
  datum     date not null,
  cas_od    time not null,
  cas_do    time,
  misto     text,
  pozn      text,
  zruseno   boolean not null default false,
  serie     uuid,
  vytvoril  uuid default auth.uid(),
  vytvoreno timestamptz not null default now()
);
create index if not exists treninky_datum on public.treninky (datum);

alter table public.treninky enable row level security;

-- vidí všichni schválení členové, vytváří / upravuje / maže správce klubu a admin
drop policy if exists "treninky: čtení" on public.treninky;
create policy "treninky: čtení" on public.treninky for select to authenticated using (public.je_clen());
drop policy if exists "treninky: zápis" on public.treninky;
create policy "treninky: zápis" on public.treninky for all to authenticated
  using (public.ridi_klub()) with check (public.ridi_klub());

grant select, insert, update, delete on public.treninky to authenticated;
