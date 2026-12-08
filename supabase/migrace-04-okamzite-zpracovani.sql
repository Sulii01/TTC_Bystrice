-- =====================================================================
-- Migrace 04: okamžité zpracování stránek ze STIS
-- =====================================================================
-- Po každém nahrání stránky tlačítkem „Poslat na web TTC“ (uložení do tabulky
-- stis_stranky) databáze sama požádá GitHub, ať spustí „Aktualizace dat ze STIS“.
-- Na webu se pak nahraná stránka objeví za 2–3 minuty (místo „do hodiny“, kdy GitHub
-- naplánované běhy často vynechává). Hodinový běh zůstává jako záloha.
--
-- Přístupový klíč GitHubu se NEUKLÁDÁ sem ani do repozitáře. Uloží se zvlášť do
-- trezoru Supabase (Vault) příkazem, který správce spustí sám (viz zapisky.md, sekce 13):
--   select vault.create_secret('github_pat_…', 'github_token');
-- Klíč má jen oprávnění „Actions: Read and write“ k repozitáři TTC_Bystrice
-- (umí spustit zpracování, neumí měnit obsah webu).
--
-- Spustit v Supabase: SQL Editor → New query → vložit celý soubor → Run.
-- Spustit znovu je bezpečné.
-- =====================================================================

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
