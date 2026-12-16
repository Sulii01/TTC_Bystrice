-- =====================================================================
-- Migrace 06: více rolí na člověka + více fotek u aktuality
-- =====================================================================
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné.
--
-- Role (sloupec clenove.role je teď SEZNAM, člověk jich může mít víc najednou):
--   admin   — všechno, jako jediný smí udělit/odebrat roli admin
--   spravce — celý klub v Interní (týmy, tréninky, ankety, členové) + aktuality a galerie
--   editor  — aktuality, fotogalerie, data ze STIS (sekce Správa)
--   (prázdný seznam = běžný člen; kapitán se dál určuje u týmu v tabulce kapitani)
-- Další role se přidají novou migrací (úprava kontroly clenove_role_platne).
-- Administrace webu teď bere role z tabulky clenove (role_uzivatelu zůstává jen jako záloha).
-- =====================================================================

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
