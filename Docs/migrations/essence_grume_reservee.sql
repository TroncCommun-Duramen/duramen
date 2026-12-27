-- Une grume réservée pour un projet garde son essence (27 déc. 2026) — ajout uniquement.
-- Le reste se corrige toujours (mesures, provenance, repère…).
create function public.refuser_essence_grume_reservee()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from reservations r cross join lateral jsonb_array_elements(r.grumes) g
              where r.commune_code = old.commune_code and g->>'grume_id' = old.id::text) then
    raise exception 'GRUME RÉSERVÉE POUR UN PROJET : %', coalesce(old.nom, old.id::text);
  end if;
  return new;
end;
$$;
revoke execute on function public.refuser_essence_grume_reservee() from public, anon, authenticated;
create trigger trg_grume_reservee_essence before update on public.grumes
  for each row when (old.essence is distinct from new.essence)
  execute function public.refuser_essence_grume_reservee();
