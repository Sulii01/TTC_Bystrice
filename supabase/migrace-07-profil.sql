-- =====================================================================
-- Migrace 07: profilová fotka + jméno ze soupisky se vybírá jen jednou
-- =====================================================================
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné.
--
-- - clenove.foto: profilová fotka (úložiště „profily“, složka = ID uživatele);
--   vidí ji jen přihlášení členové v Interní (adresa fotky ale není tajná).
-- - Kdo už má přiřazené jméno ze soupisky, nemůže si ho sám změnit (jen správce/admin).
-- =====================================================================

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
