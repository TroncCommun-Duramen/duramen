-- Grumes en stock de la métropole, avec leur état et le débit externalisé
-- (27 déc. 2026). Variante de grumes_en_stock_partagees(), qui reste en place
-- pour les versions précédentes de l'app. Le code de la commune n'est jamais rendu.
create function public.grumes_en_stock_metropole()
returns table(id uuid, nom text, essence text, commune text, cause text, provenance text, annee text,
              vol_brut numeric, vol_utile numeric, date text, date_iso timestamptz, grumes jsonb,
              created_at timestamptz, date_abattage date, repere text, etat text, debit_externe boolean)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.nom, p.essence, p.commune, p.cause, p.provenance, p.annee, p.vol_brut, p.vol_utile,
         p.date, p.date_iso, p.grumes, p.created_at, p.date_abattage, p.repere, g.etat, g.debit_externe
    from grumes_en_stock_partagees() p join grumes g on g.id = p.id
   order by p.created_at desc;
$$;
