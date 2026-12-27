-- Une sortie de stock ne se supprime plus depuis l'app (27 déc. 2026).
-- Aucun écran ne s'en servait. Pour revenir en arrière :
--   grant delete on public.extractions to anon, authenticated;
--   create policy extractions_delete on public.extractions for delete
--     using (commune_code = get_commune_code() and get_commune_code() <> '');
drop policy if exists extractions_delete on public.extractions;
revoke delete, truncate on public.extractions from anon, authenticated;
