# TaskFlow

Jednoduchý správca úloh vytvorený v Reacte a TypeScripte.

## Spustenie

```bash
npm install
npm run dev
```

## Produkčný build

```bash
npm run build
```

Po prihlásení sa úlohy ukladajú do Supabase. Existujúce lokálne úlohy sa pri
prvom prihlásení automaticky importujú.

## Supabase

1. Spustite SQL migráciu `supabase/migrations/001_create_tasks.sql` v Supabase SQL Editore.
2. Skopírujte `.env.example` ako `.env.local` a doplňte Project URL a publishable key.
3. Vo Verceli nastavte rovnaké premenné prostredia.

Po prihlásení sa úlohy ukladajú do Supabase a synchronizujú medzi zariadeniami.
