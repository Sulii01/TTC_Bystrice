-- =====================================================================
-- Migrace 05: členská sekce (clenove.html) — účty členů, odpovědi na zápasy
-- a tréninky, sestavy, přeložení zápasů, ankety
-- =====================================================================
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné (nic nesmaže).
--
-- Role v členské sekci (tabulka clenove):
--   clen    — vidí týmy, na jejichž soupisce je (a odpovídá na jejich zápasy), tréninky, ankety
--   spravce — vidí a řídí celý klub (sestavy, přeložení, tréninky, ankety, členové)
--   admin   — totéž; jako jediný smí udělit/odebrat roli admin
-- Kapitán = člen zapsaný v tabulce kapitani u konkrétního týmu (řídí jen ten tým).
-- Nový člen se zaregistruje přes pozvánkový odkaz (kód v tabulce nastaveni) a čeká
-- na schválení správcem nebo adminem. Do té doby nevidí nic.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- členové ----------
create table if not exists public.clenove (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  hrac_id   text unique,                 -- ID hráče na STIS (null = není na soupisce / ještě nepropojeno)
  jmeno     text not null,
  role      text not null default 'clen' check (role in ('clen', 'spravce', 'admin')),
  schvaleno boolean not null default false,
  vytvoreno timestamptz not null default now()
);

-- kdo je na které soupisce (kopie ze STIS; aktualizuje správce/admin tlačítkem v sekci Členové)
create table if not exists public.soupisky (
  hrac_id text not null,
  tym     text not null check (tym in ('A', 'B', 'C', 'D')),
  jmeno   text not null,
  primary key (hrac_id, tym)
);

create table if not exists public.kapitani (
  tym     text primary key check (tym in ('A', 'B', 'C', 'D')),
  user_id uuid not null references public.clenove (user_id) on delete cascade
);

-- pozvánkový kód a rozvrh tréninků
create table if not exists public.nastaveni (
  klic    text primary key,
  hodnota jsonb not null
);

-- ---------- pomocné funkce pro pravidla ----------
create or replace function public.clen_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.clenove where user_id = auth.uid() and schvaleno
$$;

create or replace function public.je_clen()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clenove where user_id = auth.uid() and schvaleno)
$$;

create or replace function public.ridi_klub()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.clen_role() in ('spravce', 'admin'), false)
$$;

create or replace function public.moje_tymy()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(s.tym), '{}')
    from public.clenove c join public.soupisky s on s.hrac_id = c.hrac_id
   where c.user_id = auth.uid() and c.schvaleno
$$;

create or replace function public.je_kapitan(t text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.kapitani k join public.clenove c on c.user_id = k.user_id
                  where k.tym = t and k.user_id = auth.uid() and c.schvaleno)
$$;

-- vidí daný tým (null = týká se celého klubu, např. trénink)
create or replace function public.vidi_tym(t text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.je_clen() and (t is null or public.ridi_klub() or t = any (public.moje_tymy()) or public.je_kapitan(t))
$$;

create or replace function public.ridi_tym(t text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.ridi_klub() or (t is not null and public.je_kapitan(t))
$$;

-- ---------- registrace přes pozvánkový odkaz ----------
-- Přihlášený uživatel (po registraci e-mailem a heslem) se tím přiřadí ke jménu ze soupisky.
-- Nový člen potřebuje platný kód z odkazu a čeká na schválení. Kdo už členem je
-- (např. admin), jen si propojí své jméno — kód nepotřebuje.
create or replace function public.registrovat_clena(kod text, p_hrac_id text, p_jmeno text)
returns text language plpgsql security definer set search_path = public as $$
declare
  ja uuid := auth.uid();
  platny text;
begin
  if ja is null then raise exception 'Nejste přihlášeni.'; end if;
  if coalesce(trim(p_jmeno), '') = '' then raise exception 'Chybí jméno.'; end if;
  if p_hrac_id is not null and exists (select 1 from public.clenove where hrac_id = p_hrac_id and user_id <> ja) then
    raise exception 'Tento hráč už má účet. Pokud jste to vy, napište správci oddílu.';
  end if;
  if exists (select 1 from public.clenove where user_id = ja) then
    update public.clenove set hrac_id = p_hrac_id, jmeno = trim(p_jmeno) where user_id = ja;
    return 'propojeno';
  end if;
  select hodnota #>> '{}' into platny from public.nastaveni where klic = 'pozvanka';
  if platny is null or kod is distinct from platny then
    raise exception 'Odkaz na registraci je neplatný nebo starý. Požádejte správce o nový.';
  end if;
  insert into public.clenove (user_id, hrac_id, jmeno) values (ja, p_hrac_id, trim(p_jmeno));
  return 'ceka';
end;
$$;
revoke all on function public.registrovat_clena(text, text, text) from public, anon;
grant execute on function public.registrovat_clena(text, text, text) to authenticated;

-- správce nesmí udělit ani odebrat roli admin (to smí jen admin)
create or replace function public.hlidat_roli_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.clen_role(), '') <> 'admin' and auth.uid() is not null
     and ((tg_op in ('UPDATE', 'DELETE') and old.role = 'admin') or (tg_op in ('INSERT', 'UPDATE') and new.role = 'admin')) then
    raise exception 'Roli admin může měnit jen admin.';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists clenove_hlidat_admin on public.clenove;
create trigger clenove_hlidat_admin before insert or update or delete on public.clenove
  for each row execute function public.hlidat_roli_admin();

-- ---------- události: odpovědi, přeložení, sestavy, tréninky ----------
-- Zápasy samotné jsou v data/zapasy.json (z rozpisu na STIS); klíč události:
--   zápas   'z:B-13'      (tým + kolo — nezmění se ani po přeložení)
--   trénink 't:2027-01-12'
create table if not exists public.odpovedi (
  udalost text not null,
  tym     text check (tym in ('A', 'B', 'C', 'D')),   -- null = trénink
  user_id uuid not null default auth.uid() references public.clenove (user_id) on delete cascade,
  odpoved text not null check (odpoved in ('ano', 'mozna', 'ne')),
  zmeneno timestamptz not null default now(),
  primary key (udalost, user_id)
);

create table if not exists public.zapasy_zmeny (       -- přeložené zápasy
  udalost text primary key,
  tym     text not null check (tym in ('A', 'B', 'C', 'D')),
  datum   date not null,
  cas     time not null,
  duvod   text,
  zmenil  uuid default auth.uid(),
  zmeneno timestamptz not null default now()
);

create table if not exists public.sestavy (
  udalost   text primary key,
  tym       text not null check (tym in ('A', 'B', 'C', 'D')),
  hraci     uuid[] not null default '{}',
  potvrzena boolean not null default false,
  zmenil    uuid default auth.uid(),
  zmeneno   timestamptz not null default now()
);

create table if not exists public.treninky_zmeny (     -- zrušené tréninky / poznámky
  datum   date primary key,
  zruseno boolean not null default false,
  pozn    text,
  zmenil  uuid default auth.uid()
);

-- ---------- ankety ----------
create table if not exists public.ankety (
  id        uuid primary key default gen_random_uuid(),
  otazka    text not null,
  moznosti  text[] not null check (array_length(moznosti, 1) between 2 and 8),
  vice      boolean not null default false,
  tym       text check (tym in ('A', 'B', 'C', 'D')),   -- null = celý klub
  uzavre    timestamptz,
  autor     uuid default auth.uid() references public.clenove (user_id) on delete set null,
  vytvoreno timestamptz not null default now()
);

create table if not exists public.hlasy (
  anketa  uuid not null references public.ankety (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.clenove (user_id) on delete cascade,
  moznost int not null,
  primary key (anketa, user_id, moznost)
);

-- ---------- pravidla (RLS) ----------
alter table public.clenove        enable row level security;
alter table public.soupisky       enable row level security;
alter table public.kapitani       enable row level security;
alter table public.nastaveni      enable row level security;
alter table public.odpovedi       enable row level security;
alter table public.zapasy_zmeny   enable row level security;
alter table public.sestavy        enable row level security;
alter table public.treninky_zmeny enable row level security;
alter table public.ankety         enable row level security;
alter table public.hlasy          enable row level security;

-- clenove: schválení členové vidí ostatní; každý vidí svůj řádek (i čekající)
drop policy if exists "clenove: čtení" on public.clenove;
create policy "clenove: čtení" on public.clenove for select to authenticated
  using (user_id = auth.uid() or public.je_clen());
drop policy if exists "clenove: úprava" on public.clenove;
create policy "clenove: úprava" on public.clenove for update to authenticated
  using (public.ridi_klub()) with check (public.ridi_klub());
drop policy if exists "clenove: smazání" on public.clenove;
create policy "clenove: smazání" on public.clenove for delete to authenticated
  using (public.ridi_klub() and user_id <> auth.uid());

drop policy if exists "soupisky: čtení" on public.soupisky;
create policy "soupisky: čtení" on public.soupisky for select to authenticated using (public.je_clen());
drop policy if exists "soupisky: zápis" on public.soupisky;
create policy "soupisky: zápis" on public.soupisky for all to authenticated
  using (public.ridi_klub()) with check (public.ridi_klub());

drop policy if exists "kapitani: čtení" on public.kapitani;
create policy "kapitani: čtení" on public.kapitani for select to authenticated using (public.je_clen());
drop policy if exists "kapitani: zápis" on public.kapitani;
create policy "kapitani: zápis" on public.kapitani for all to authenticated
  using (public.ridi_klub()) with check (public.ridi_klub());

-- nastaveni: rozvrh tréninků čtou všichni členové, pozvánku jen správce/admin
drop policy if exists "nastaveni: čtení" on public.nastaveni;
create policy "nastaveni: čtení" on public.nastaveni for select to authenticated
  using (public.ridi_klub() or (klic <> 'pozvanka' and public.je_clen()));
drop policy if exists "nastaveni: zápis" on public.nastaveni;
create policy "nastaveni: zápis" on public.nastaveni for all to authenticated
  using (public.ridi_klub()) with check (public.ridi_klub());

drop policy if exists "odpovedi: čtení" on public.odpovedi;
create policy "odpovedi: čtení" on public.odpovedi for select to authenticated using (public.vidi_tym(tym));
drop policy if exists "odpovedi: vlastní" on public.odpovedi;
create policy "odpovedi: vlastní" on public.odpovedi for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.je_clen() and (tym is null or tym = any (public.moje_tymy())));

drop policy if exists "zapasy_zmeny: čtení" on public.zapasy_zmeny;
create policy "zapasy_zmeny: čtení" on public.zapasy_zmeny for select to authenticated using (public.je_clen());
drop policy if exists "zapasy_zmeny: zápis" on public.zapasy_zmeny;
create policy "zapasy_zmeny: zápis" on public.zapasy_zmeny for all to authenticated
  using (public.ridi_tym(tym)) with check (public.ridi_tym(tym));

drop policy if exists "sestavy: čtení" on public.sestavy;
create policy "sestavy: čtení" on public.sestavy for select to authenticated using (public.vidi_tym(tym));
drop policy if exists "sestavy: zápis" on public.sestavy;
create policy "sestavy: zápis" on public.sestavy for all to authenticated
  using (public.ridi_tym(tym)) with check (public.ridi_tym(tym));

drop policy if exists "treninky_zmeny: čtení" on public.treninky_zmeny;
create policy "treninky_zmeny: čtení" on public.treninky_zmeny for select to authenticated using (public.je_clen());
drop policy if exists "treninky_zmeny: zápis" on public.treninky_zmeny;
create policy "treninky_zmeny: zápis" on public.treninky_zmeny for all to authenticated
  using (public.ridi_klub()) with check (public.ridi_klub());

drop policy if exists "ankety: čtení" on public.ankety;
create policy "ankety: čtení" on public.ankety for select to authenticated using (public.je_clen());
drop policy if exists "ankety: přidání" on public.ankety;
create policy "ankety: přidání" on public.ankety for insert to authenticated
  with check (autor = auth.uid() and (public.ridi_klub() or (tym is not null and public.je_kapitan(tym))));
drop policy if exists "ankety: smazání" on public.ankety;
create policy "ankety: smazání" on public.ankety for delete to authenticated
  using (public.ridi_klub() or autor = auth.uid());

drop policy if exists "hlasy: čtení" on public.hlasy;
create policy "hlasy: čtení" on public.hlasy for select to authenticated using (public.je_clen());
drop policy if exists "hlasy: vlastní" on public.hlasy;
create policy "hlasy: vlastní" on public.hlasy for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.je_clen() and exists (
    select 1 from public.ankety a where a.id = anketa
       and (a.tym is null or a.tym = any (public.moje_tymy()) or public.ridi_klub())
       and (a.uzavre is null or a.uzavre > now())));

grant select, update, delete on public.clenove to authenticated;
grant select, insert, update, delete on public.soupisky, public.kapitani, public.nastaveni, public.odpovedi,
  public.zapasy_zmeny, public.sestavy, public.treninky_zmeny, public.ankety, public.hlasy to authenticated;

-- ---------- výchozí data ----------
-- pozvánkový kód (náhodný; správce ho může v sekci Členové vygenerovat znovu)
insert into public.nastaveni (klic, hodnota)
  values ('pozvanka', to_jsonb(encode(gen_random_bytes(9), 'hex')))
  on conflict (klic) do nothing;
-- rozvrh tréninků (správce upraví v sekci Členové): dny 1 = pondělí … 7 = neděle
insert into public.nastaveni (klic, hodnota)
  values ('treninky', '{"dny": [], "cas": "18:00", "misto": "herna ZŠ Bystřice"}'::jsonb)
  on conflict (klic) do nothing;

-- dosavadní admini webu jsou rovnou admini členské sekce (jméno si propojí po přihlášení)
insert into public.clenove (user_id, jmeno, role, schvaleno)
  select user_id, coalesce(jmeno, 'Admin'), 'admin', true from public.role_uzivatelu where role = 'admin'
  on conflict (user_id) do nothing;

-- soupisky podle STIS (stav 12/2026)
insert into public.soupisky (hrac_id, tym, jmeno) values
  ('53670', 'A', 'Šedivý Radek'),
  ('43940', 'A', 'Adamczyk Martin'),
  ('59417', 'A', 'Wawreczka Česlav'),
  ('11358', 'A', 'Sýkora Pavel'),
  ('43946', 'A', 'Bruk Tomáš'),
  ('43946', 'B', 'Bruk Tomáš'),
  ('61890', 'C', 'Stonavský Luděk'),
  ('43939', 'A', 'Matloch Tadeusz'),
  ('43939', 'B', 'Matloch Tadeusz'),
  ('43944', 'A', 'Šedivý Milan'),
  ('43944', 'B', 'Šedivý Milan'),
  ('43945', 'A', 'Kolodziej Česlav'),
  ('43945', 'B', 'Kolodziej Česlav'),
  ('43941', 'A', 'Telecký Jaroslav'),
  ('43941', 'B', 'Telecký Jaroslav'),
  ('43941', 'C', 'Telecký Jaroslav'),
  ('43955', 'A', 'Szopa Richard'),
  ('43955', 'B', 'Szopa Richard'),
  ('43955', 'C', 'Szopa Richard'),
  ('64955', 'B', 'Marosz Daniel'),
  ('64955', 'C', 'Marosz Daniel'),
  ('64955', 'D', 'Marosz Daniel'),
  ('33363', 'A', 'Buda Boleslav'),
  ('33363', 'B', 'Buda Boleslav'),
  ('33363', 'C', 'Buda Boleslav'),
  ('70193', 'B', 'Šulák Jan'),
  ('70193', 'C', 'Šulák Jan'),
  ('70193', 'D', 'Šulák Jan'),
  ('84766', 'A', 'Ott Jiří Domink'),
  ('84766', 'C', 'Ott Jiří Domink'),
  ('84766', 'D', 'Ott Jiří Domink'),
  ('43949', 'B', 'Chrapek Jan'),
  ('43949', 'C', 'Chrapek Jan'),
  ('43949', 'D', 'Chrapek Jan'),
  ('43951', 'B', 'Blahoňovský Marek'),
  ('43951', 'C', 'Blahoňovský Marek'),
  ('43951', 'D', 'Blahoňovský Marek'),
  ('43953', 'B', 'Marosz Milan'),
  ('43953', 'C', 'Marosz Milan'),
  ('43953', 'D', 'Marosz Milan'),
  ('54892', 'A', 'Bojko Dominik'),
  ('54892', 'C', 'Bojko Dominik'),
  ('54892', 'D', 'Bojko Dominik'),
  ('43956', 'B', 'Lisztwan Leszek'),
  ('43956', 'C', 'Lisztwan Leszek'),
  ('43956', 'D', 'Lisztwan Leszek'),
  ('43948', 'C', 'Paszek Česlav'),
  ('43948', 'D', 'Paszek Česlav'),
  ('66770', 'A', 'Ebr Robert'),
  ('66770', 'C', 'Ebr Robert'),
  ('66770', 'D', 'Ebr Robert'),
  ('92338', 'A', 'Ebr Alexandr'),
  ('92338', 'C', 'Ebr Alexandr'),
  ('92338', 'D', 'Ebr Alexandr'),
  ('84767', 'A', 'Raszka Matěj'),
  ('84767', 'C', 'Raszka Matěj'),
  ('84767', 'D', 'Raszka Matěj')
on conflict (hrac_id, tym) do update set jmeno = excluded.jmeno;
