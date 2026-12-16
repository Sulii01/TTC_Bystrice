-- =====================================================================
-- TTC Bystřice — databáze pro aktuality a fotogalerii (Supabase)
-- =====================================================================
-- Jak použít: v Supabase otevřete SQL Editor → New query, vložte CELÝ
-- tento soubor a klikněte na Run. Skript jde spustit i opakovaně.
--
-- Role uživatelů:
--   admin  — smí vše (přidávat, upravovat a mazat i cizí příspěvky a fotky)
--   editor — smí přidávat; upravovat a mazat jen svoje příspěvky a fotky
-- Návštěvníci webu (bez přihlášení) smí obsah jen číst.
-- =====================================================================


-- ---------- Role uživatelů ----------
create table if not exists public.role_uzivatelu (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role    text not null check (role in ('admin', 'editor')),
  jmeno   text
);

-- Vrátí roli přihlášeného uživatele ('admin' / 'editor' / null).
-- "security definer" = funkce smí číst tabulku rolí i tam, kde to běžnému
-- uživateli pravidla nedovolí (jinak by se pravidla zacyklila).
create or replace function public.moje_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.role_uzivatelu where user_id = auth.uid()
$$;

alter table public.role_uzivatelu enable row level security;

drop policy if exists "role: čte vlastní nebo admin" on public.role_uzivatelu;
create policy "role: čte vlastní nebo admin" on public.role_uzivatelu
  for select to authenticated
  using (user_id = auth.uid() or public.moje_role() = 'admin');
-- Zápis do tabulky rolí není přes web povolený vůbec — role se nastavují
-- jen v Supabase (SQL Editor / Table Editor), viz zapisky.md.


-- ---------- Aktuality ----------
create table if not exists public.aktuality (
  id         bigint generated always as identity primary key,
  nadpis     text not null,
  text       text not null,
  stitek     text not null default 'Klub',
  datum_text text,                                   -- zobrazené datum, např. "29. 10. 2026" nebo "Celoročně"
  pripnuto   boolean not null default false,         -- připnuté aktuality jsou vždy první
  foto       text,                                   -- fotka v úložišti "aktuality" (viz migrace-02)
  vytvoreno  timestamptz not null default now(),
  autor      uuid default auth.uid() references auth.users (id) on delete set null
);

alter table public.aktuality enable row level security;

drop policy if exists "aktuality: čtení pro všechny" on public.aktuality;
create policy "aktuality: čtení pro všechny" on public.aktuality
  for select to anon, authenticated using (true);

drop policy if exists "aktuality: přidání" on public.aktuality;
create policy "aktuality: přidání" on public.aktuality
  for insert to authenticated
  with check (public.moje_role() in ('admin', 'editor') and autor = auth.uid());

drop policy if exists "aktuality: úprava" on public.aktuality;
create policy "aktuality: úprava" on public.aktuality
  for update to authenticated
  using (public.moje_role() = 'admin' or (public.moje_role() = 'editor' and autor = auth.uid()))
  with check (public.moje_role() = 'admin' or (public.moje_role() = 'editor' and autor = auth.uid()));

drop policy if exists "aktuality: smazání" on public.aktuality;
create policy "aktuality: smazání" on public.aktuality
  for delete to authenticated
  using (public.moje_role() = 'admin' or (public.moje_role() = 'editor' and autor = auth.uid()));


-- ---------- Fotogalerie ----------
create table if not exists public.galerie (
  id        bigint generated always as identity primary key,
  cesta     text not null unique,                    -- název souboru v úložišti "galerie"
  popisek   text,
  rok       integer not null default extract(year from now() at time zone 'Europe/Prague')::integer
            check (rok between 2000 and 2100),       -- album (rok), do kterého fotka patří
  vytvoreno timestamptz not null default now(),
  autor     uuid default auth.uid() references auth.users (id) on delete set null
);

alter table public.galerie enable row level security;

drop policy if exists "galerie: čtení pro všechny" on public.galerie;
create policy "galerie: čtení pro všechny" on public.galerie
  for select to anon, authenticated using (true);

drop policy if exists "galerie: přidání" on public.galerie;
create policy "galerie: přidání" on public.galerie
  for insert to authenticated
  with check (public.moje_role() in ('admin', 'editor') and autor = auth.uid());

drop policy if exists "galerie: úprava" on public.galerie;
create policy "galerie: úprava" on public.galerie
  for update to authenticated
  using (public.moje_role() = 'admin' or (public.moje_role() = 'editor' and autor = auth.uid()))
  with check (public.moje_role() = 'admin' or (public.moje_role() = 'editor' and autor = auth.uid()));

drop policy if exists "galerie: smazání" on public.galerie;
create policy "galerie: smazání" on public.galerie
  for delete to authenticated
  using (public.moje_role() = 'admin' or (public.moje_role() = 'editor' and autor = auth.uid()));


-- ---------- Úložiště fotek (Storage) ----------
-- Veřejný "bucket" = fotky jde zobrazit na webu bez přihlášení,
-- nahrávat a mazat je ale smí jen přihlášení admini/editoři.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('galerie', 'galerie', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "galerie soubory: nahrání" on storage.objects;
create policy "galerie soubory: nahrání" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'galerie' and public.moje_role() in ('admin', 'editor'));

drop policy if exists "galerie soubory: smazání" on storage.objects;
create policy "galerie soubory: smazání" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'galerie' and (
      public.moje_role() = 'admin'
      or (public.moje_role() = 'editor' and exists (
        select 1 from public.galerie g where g.cesta = storage.objects.name and g.autor = auth.uid()
      ))
    )
  );


-- ---------- Přístupová práva pro web (Data API) ----------
-- Samotná pravidla výše říkají, KDO smí CO; tady se tabulky zpřístupní webu.
grant usage on schema public to anon, authenticated;
grant select on public.aktuality, public.galerie to anon, authenticated;
grant insert, update, delete on public.aktuality, public.galerie to authenticated;
grant select on public.role_uzivatelu to authenticated;
grant execute on function public.moje_role() to anon, authenticated;


-- ---------- Přenesení současných aktualit z webu (jen poprvé) ----------
insert into public.aktuality (nadpis, text, stitek, datum_text, pripnuto, vytvoreno, autor)
select * from (values
  ('Nové klubové stránky jsou tu!',
   'Spouštíme nový web TTC Bystřice, kde budeme přinášet aktuality, výsledky zápasů, tabulky soutěží a soupisky všech čtyř našich družstev. Sledujte nás i nadále.',
   'Klub', 'Srpen 2026', false, timestamptz '2026-08-15 12:00+02', null::uuid),
  ('Příprava na novou sezónu',
   'Rozlosování a tabulky soutěží pro ročník 2026/2027 zveřejní STIS ČAST před zahájením soutěží. Jakmile budou k dispozici první termíny, doplníme je zde i v sekcích jednotlivých družstev.',
   'Sezóna', 'Sezóna 2026/2027', false, timestamptz '2026-08-20 12:00+02', null::uuid),
  ('Hledáme nové hráče a hráčky',
   'Máte rádi stolní tenis a chcete si zahrát závodně i rekreačně? Ozvěte se nám na kontaktní e-mail níže — rádi vás přivítáme na tréninku v naší herně.',
   'Nábor', 'Celoročně', true, timestamptz '2026-08-01 12:00+02', null::uuid)
) as v
where not exists (select 1 from public.aktuality);

-- ---------------------------------------------------------------------
-- Okamžité zpracování stránek ze STIS (= migrace-04-okamzite-zpracovani.sql)
-- Klíč GitHubu se ukládá zvlášť: select vault.create_secret('github_pat_…', 'github_token');
-- ---------------------------------------------------------------------
-- pg_net = odesílání webových požadavků z databáze (na pozadí, nahrávání nezdržuje)
create extension if not exists pg_net;

create or replace function public.spustit_zpracovani_stis()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  klic text;
begin
  select decrypted_secret into klic
    from vault.decrypted_secrets
   where name = 'github_token'
   limit 1;

  if klic is null or klic = '' then
    return null;   -- klíč zatím není uložený → nic nedělat (zpracuje to hodinový běh)
  end if;

  perform net.http_post(
    url     := 'https://api.github.com/repos/Sulii01/TTC_Bystrice/actions/workflows/aktualizovat-data.yml/dispatches',
    body    := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || klic,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'ttc-bystrice-supabase',
      'Content-Type', 'application/json'
    )
  );
  return null;
exception when others then
  -- spuštění zpracování nesmí nikdy zabránit uložení stránky
  raise warning 'Spuštění zpracování na GitHubu se nepovedlo: %', sqlerrm;
  return null;
end;
$$;

revoke all on function public.spustit_zpracovani_stis() from public, anon, authenticated;

-- Jednou za nahrání: stránka se ukládá příkazem upsert (insert … on conflict do update),
-- u kterého se spouštěč „po insertu, jednou za příkaz“ spustí vždy — i když stránka
-- už v tabulce byla a jen se přepsala.
drop trigger if exists stis_stranky_zpracovat on public.stis_stranky;
create trigger stis_stranky_zpracovat
  after insert on public.stis_stranky
  for each statement
  execute function public.spustit_zpracovani_stis();

-- ---------------------------------------------------------------------
-- Členská sekce (= migrace-05-clenska-sekce.sql)
-- ---------------------------------------------------------------------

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

-- ---------------------------------------------------------------------
-- Více rolí, více fotek u aktuality (= migrace-06-role-a-fotky.sql)
-- ---------------------------------------------------------------------
-- ---------- clenove.role: text -> seznam ----------
-- hlídání role admin během převodu vypnout (stará verze hlídače počítá s textovou rolí);
-- zapne se znovu na konci souboru už v nové verzi
alter table public.clenove disable trigger clenove_hlidat_admin;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'clenove' and column_name = 'role' and data_type = 'text') then
    alter table public.clenove rename column role to role_puvodni;
    alter table public.clenove add column role text[] not null default '{}';
    update public.clenove set role = case when role_puvodni in ('spravce', 'admin') then array[role_puvodni] else '{}' end;
    alter table public.clenove drop column role_puvodni;
  end if;
end $$;

alter table public.clenove drop constraint if exists clenove_role_platne;
alter table public.clenove add constraint clenove_role_platne
  check (role <@ array['admin', 'spravce', 'editor']::text[]);

-- ---------- funkce pro pravidla ----------
create or replace function public.ma_roli(r text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clenove where user_id = auth.uid() and schvaleno and r = any (role))
$$;

create or replace function public.ridi_klub()
returns boolean language sql stable security definer set search_path = public as $$
  select public.ma_roli('spravce') or public.ma_roli('admin')
$$;

-- zachováno kvůli kompatibilitě: „nejvyšší“ role přihlášeného
create or replace function public.clen_role()
returns text language sql stable security definer set search_path = public as $$
  select case when public.ma_roli('admin') then 'admin' when public.ma_roli('spravce') then 'spravce'
              when public.ma_roli('editor') then 'editor' when public.je_clen() then 'clen' end
$$;

-- Role pro aktuality, galerii a data ze STIS (pravidla z dřívějších migrací ji používají):
--   admin/správce → 'admin' (smí vše), editor → 'editor' (přidává, upravuje svoje)
create or replace function public.moje_role()
returns text language sql stable security definer set search_path = public as $$
  select case
    when public.ma_roli('admin') or public.ma_roli('spravce') then 'admin'
    when public.ma_roli('editor') then 'editor'
    else (select role from public.role_uzivatelu where user_id = auth.uid())
  end
$$;

-- roli admin smí udělit nebo odebrat jen admin
create or replace function public.hlidat_roli_admin()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  stary boolean := tg_op in ('UPDATE', 'DELETE') and 'admin' = any (old.role);
  novy  boolean := tg_op in ('INSERT', 'UPDATE') and 'admin' = any (new.role);
begin
  if auth.uid() is not null and not public.ma_roli('admin')
     and ((tg_op = 'UPDATE' and stary is distinct from novy) or (tg_op = 'INSERT' and novy) or (tg_op = 'DELETE' and stary)) then
    raise exception 'Roli admin může měnit jen admin.';
  end if;
  return coalesce(new, old);
end;
$$;

-- dosavadní editoři a admini z administrace → do členské sekce (role se sloučí)
insert into public.clenove as c (user_id, jmeno, role, schvaleno)
  select r.user_id, coalesce(r.jmeno, 'Správce webu'), array[r.role], true from public.role_uzivatelu r
  on conflict (user_id) do update
    set role = (select array_agg(distinct x) from unnest(c.role || excluded.role) x);

alter table public.clenove enable trigger clenove_hlidat_admin;

-- ---------- aktuality: více fotek ----------
alter table public.aktuality add column if not exists fotky text[] not null default '{}';
update public.aktuality set fotky = array[foto] where foto is not null and fotky = '{}';

drop policy if exists "aktuality soubory: smazání" on storage.objects;
create policy "aktuality soubory: smazání" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'aktuality' and (
      public.moje_role() = 'admin'
      or (public.moje_role() = 'editor' and exists (
        select 1 from public.aktuality a
         where (a.foto = storage.objects.name or storage.objects.name = any (a.fotky)) and a.autor = auth.uid()))
    )
  );

-- ---------------------------------------------------------------------
-- Profilovky, jméno ze soupisky jen jednou (= migrace-07-profil.sql)
-- ---------------------------------------------------------------------

alter table public.clenove add column if not exists foto text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profily', 'profily', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- každý nahrává a maže jen ve své složce profily/<ID uživatele>/...
drop policy if exists "profily: nahrání" on storage.objects;
create policy "profily: nahrání" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profily' and (storage.foldername(name))[1] = auth.uid()::text and public.je_clen());

drop policy if exists "profily: smazání" on storage.objects;
create policy "profily: smazání" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profily' and ((storage.foldername(name))[1] = auth.uid()::text or public.ridi_klub()));

-- nastavení vlastní profilovky (jiné sloupce si člen sám měnit nesmí)
create or replace function public.nastavit_profilovku(p_cesta text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.je_clen() then raise exception 'Nejste schválený člen.'; end if;
  if p_cesta is not null and split_part(p_cesta, '/', 1) <> auth.uid()::text then
    raise exception 'Neplatná cesta k fotce.';
  end if;
  update public.clenove set foto = p_cesta where user_id = auth.uid();
end;
$$;
revoke all on function public.nastavit_profilovku(text) from public, anon;
grant execute on function public.nastavit_profilovku(text) to authenticated;

-- registrace / propojení: jméno ze soupisky jen jednou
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
    -- jméno ze soupisky se vybírá jen jednou; změnu udělá správce / admin
    if exists (select 1 from public.clenove where user_id = ja and hrac_id is not null) then
      raise exception 'Jméno ze soupisky už máte přiřazené. Změnu udělá správce oddílu.';
    end if;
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

-- ---------------------------------------------------------------------
-- Tréninky jako termíny v kalendáři (= migrace-08-treninky.sql)
-- ---------------------------------------------------------------------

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

-- ---------------------------------------------------------------------
-- Interní jen pro hráče klubu (= migrace-09-interni-jen-clenove.sql)
-- ---------------------------------------------------------------------

create or replace function public.je_clen()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clenove
                  where user_id = auth.uid() and schvaleno
                    and (hrac_id is not null or role && array['spravce', 'admin']::text[]))
$$;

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
    -- jméno ze soupisky se vybírá jen jednou (při registraci); po schválení si ho
    -- sám přiřadit nesmí nikdo kromě správce/admina (jinak by si editor mimo klub
    -- „přivlastnil“ hráče a dostal se do Interní)
    if exists (select 1 from public.clenove where user_id = ja and hrac_id is not null) then
      raise exception 'Jméno ze soupisky už máte přiřazené. Změnu udělá správce oddílu.';
    end if;
    if exists (select 1 from public.clenove where user_id = ja and schvaleno) and not public.ridi_klub() then
      raise exception 'Jméno ze soupisky vám přiřadí správce oddílu.';
    end if;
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

-- ---------------------------------------------------------------------
-- Upravitelné texty webu (= migrace-10-obsah-webu.sql)
-- ---------------------------------------------------------------------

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

-- ---------------------------------------------------------------------
-- Členové mimo soupisky: Tréninky a Ankety (= migrace-11-clenove-mimo-soupisky.sql)
-- ---------------------------------------------------------------------

-- smí do Interní (aspoň Tréninky a Ankety)
create or replace function public.smi_interni()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.clenove
                  where user_id = auth.uid() and schvaleno
                    and (hrac_id is not null
                         or role && array['spravce', 'admin']::text[]
                         or not (coalesce(role, '{}'::text[]) && array['editor']::text[])))
$$;
grant execute on function public.smi_interni() to authenticated;

-- null = týká se celého klubu (trénink) → stačí smi_interni(); tým → jen hráči / kapitán / správce
create or replace function public.vidi_tym(t text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when t is null then public.smi_interni()
              else public.je_clen() and (public.ridi_klub() or t = any (public.moje_tymy()) or public.je_kapitan(t)) end
$$;

drop policy if exists "clenove: čtení" on public.clenove;
create policy "clenove: čtení" on public.clenove for select to authenticated
  using (user_id = auth.uid() or public.smi_interni());

drop policy if exists "odpovedi: vlastní" on public.odpovedi;
create policy "odpovedi: vlastní" on public.odpovedi for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (
    (tym is null and public.smi_interni())
    or (tym is not null and public.je_clen() and tym = any (public.moje_tymy()))));

drop policy if exists "treninky: čtení" on public.treninky;
create policy "treninky: čtení" on public.treninky for select to authenticated using (public.smi_interni());

drop policy if exists "treninky_zmeny: čtení" on public.treninky_zmeny;
create policy "treninky_zmeny: čtení" on public.treninky_zmeny for select to authenticated using (public.smi_interni());

drop policy if exists "ankety: čtení" on public.ankety;
create policy "ankety: čtení" on public.ankety for select to authenticated
  using (public.je_clen() or (tym is null and public.smi_interni()));

drop policy if exists "hlasy: čtení" on public.hlasy;
create policy "hlasy: čtení" on public.hlasy for select to authenticated
  using (public.je_clen() or (public.smi_interni() and exists (
    select 1 from public.ankety a where a.id = anketa and a.tym is null)));

drop policy if exists "hlasy: vlastní" on public.hlasy;
create policy "hlasy: vlastní" on public.hlasy for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (
    select 1 from public.ankety a where a.id = anketa
       and ((a.tym is null and public.smi_interni())
            or (public.je_clen() and (a.tym = any (public.moje_tymy()) or public.ridi_klub())))
       and (a.uzavre is null or a.uzavre > now())));

-- profilovka
drop policy if exists "profily: nahrání" on storage.objects;
create policy "profily: nahrání" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profily' and (storage.foldername(name))[1] = auth.uid()::text and public.smi_interni());

create or replace function public.nastavit_profilovku(p_cesta text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.smi_interni() then raise exception 'Nejste schválený člen.'; end if;
  if p_cesta is not null and split_part(p_cesta, '/', 1) <> auth.uid()::text then
    raise exception 'Neplatná cesta k fotce.';
  end if;
  update public.clenove set foto = p_cesta where user_id = auth.uid();
end;
$$;
revoke all on function public.nastavit_profilovku(text) from public, anon;
grant execute on function public.nastavit_profilovku(text) to authenticated;
