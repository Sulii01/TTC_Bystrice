-- =====================================================================
-- Migrace 09: Interní jen pro členy klubu (hráče ze soupisek STIS)
-- =====================================================================
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné.
--
-- Člen klubu = schválený účet propojený s hráčem ze soupisky (clenove.hrac_id), nebo správce/admin.
-- Editor mimo klub (zaregistrovaný jako „Nejsem v seznamu“) smí jen do Správy webu
-- (aktuality, fotogalerie — ty hlídá moje_role()), do Interní ne: neuvidí zápasy, tréninky,
-- ankety ani ostatní členy.
-- =====================================================================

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
