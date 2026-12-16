# CLAUDE.md — TTC Bystřice

Úplný popis projektu, pravidla, struktura, databáze a historie jsou v **README.md** (načte se automaticky):

@README.md

## Nejdůležitější pravidla (zkráceně)

- Komunikace, texty webu, komentáře i commity **česky**; uživatel není programátor → konkrétní kroky klikání.
- „Správce“ / „správce webu“ = role **Správce klubu** (`spravce`); „designer“ = **Editor**.
- Změny jdou **rovnou do `main`** (bez PR) + pracovní větev `claude/nice-volta-gaw8ow` srovnat a pushnout.
- Při změně CSS/JS zvednout `?v=N` ve všech `*.html` (číslo je v README) a připomenout Ctrl+F5.
- Před nasazením test v Chromiu (1280 i 390 px), Supabase a STIS jen přes zkušební náhrady, SQL v místním PostgreSQL;
  uživateli říct, že test byl na zkušebních datech.
- **STIS nikdy neobcházet** (jen bookmarklet „Poslat na web TTC“).
- Změna databáze = nová idempotentní `supabase/migrace-NN-….sql` + připsat do `schema.sql`; uživatel ji spustí
  v Supabase SQL Editoru; web bez migrace musí srozumitelně hlásit, že chybí.
- Do repozitáře jen veřejný klíč `sb_publishable_…`, nikdy `sb_secret_…`.
- Po dokončení větší práce aktualizovat README.md (struktura, migrace, historie, otevřené věci).
