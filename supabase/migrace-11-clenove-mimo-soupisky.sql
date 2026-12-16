-- =====================================================================
-- Migrace 11: členové mimo soupisky vidí Tréninky a Ankety
-- =====================================================================
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné.
--
-- Schválený člen, který není na soupisce STIS (registrace „Nejsem v seznamu“, bez role
-- editor), smí do Interní, ale jen na Tréninky a klubové Ankety (ty pro celý klub):
--   - vidí tréninky, odpovídá na ně (přijdu / nepřijdu), vidí jména ostatních členů,
--   - vidí a hlasuje v anketách pro celý klub (týmové ankety ne),
--   - může si nahrát profilovku.
-- Zápasy, soupisky, sestavy a týmové ankety dál vidí jen hráči ze soupisek (je_clen()).
-- Editor mimo klub (role editor bez hráče ze soupisky) zůstává jen ve Správě webu.
-- =====================================================================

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
