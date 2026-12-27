-- Réservation de bois pour un projet (24 déc. 2026) — ajouts uniquement
create table public.reservations (
  id            uuid primary key default gen_random_uuid(),
  commune_code  text not null,
  projet        text not null check (length(trim(projet)) between 1 and 120),
  lieu          text check (lieu is null or length(lieu) <= 120),
  essence       text not null,
  volume_besoin numeric not null check (volume_besoin > 0 and volume_besoin <= 1000),
  epaisseur_mm  numeric check (epaisseur_mm is null or epaisseur_mm > 0),
  grumes        jsonb not null default '[]'::jsonb check (jsonb_typeof(grumes) = 'array'),
  produits      jsonb not null default '[]'::jsonb check (jsonb_typeof(produits) = 'array'),
  created_at    timestamptz not null default now()
);
comment on table public.reservations is
  'Bois réservé pour un projet. grumes : [{grume_id, nom}] ; produits : [{cle, quantite}]. Annuler = supprimer la ligne.';
create index reservations_commune_idx on public.reservations (commune_code);

alter table public.reservations enable row level security;
revoke all on public.reservations from anon, authenticated;
grant select, insert, delete on public.reservations to anon, authenticated;
create policy reservations_select on public.reservations for select
  using (commune_code = get_commune_code() and get_commune_code() <> '');
create policy reservations_insert on public.reservations for insert
  with check (commune_code = get_commune_code() and get_commune_code() <> '');
create policy reservations_delete on public.reservations for delete
  using (commune_code = get_commune_code() and get_commune_code() <> '');

-- Une sortie faite pour une réservation porte son identifiant
alter table public.extractions add column reservation_id uuid;

-- Pièces d'un produit réservées par les AUTRES projets (p_sauf : réservation à ignorer).
-- Les planches issues d'une grume réservée restent toutes à son projet.
create function public.pieces_reservees(p_commune text, p_cle text, p_sauf uuid)
returns numeric language sql stable security definer set search_path to 'public' as $$
  with src as (
    select e.grumes_keys,
           (e.produits -> split_part(p_cle, '_', 2)::int ->> 'quantite')::numeric
           - coalesce((select sum((s->>'quantite')::numeric)
                         from extractions x cross join lateral jsonb_array_elements(x.produits) s
                        where x.commune_code = p_commune and x.type_sortie = 'produit'
                          and s->>'cle' = p_cle), 0) as reste
      from extractions e
     where e.id = split_part(p_cle, '_', 1)::uuid
       and e.commune_code = p_commune and e.type_sortie = 'sciage'
  )
  select case
    when exists (select 1 from src, reservations r cross join lateral jsonb_array_elements(r.grumes) g
                  where r.commune_code = p_commune and r.id is distinct from p_sauf
                    and src.grumes_keys ? ((g->>'grume_id') || '_0'))
    then coalesce((select greatest(reste, 0) from src), 0)
    else coalesce((
      select sum(greatest(0, (p->>'quantite')::numeric - coalesce((
               select sum((s->>'quantite')::numeric)
                 from extractions x cross join lateral jsonb_array_elements(x.produits) s
                where x.commune_code = p_commune and x.type_sortie = 'produit'
                  and x.reservation_id = r.id and s->>'cle' = p_cle), 0)))
        from reservations r cross join lateral jsonb_array_elements(r.produits) p
       where r.commune_code = p_commune and r.id is distinct from p_sauf
         and p->>'cle' = p_cle), 0)
  end;
$$;
revoke execute on function public.pieces_reservees(text, text, uuid) from public, anon, authenticated;

-- Verrou 1 : réserver seulement du bois encore libre
create function public.verifier_nouvelle_reservation()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  prise text;
  ligne record;
  src   record;
  libre numeric;
begin
  -- Mêmes verrous que les sorties et les campagnes, dans le même ordre
  perform pg_advisory_xact_lock(hashtext('cles|' || new.commune_code));
  perform pg_advisory_xact_lock(hashtext('produits|' || new.commune_code));

  if jsonb_array_length(new.grumes) = 0 and jsonb_array_length(new.produits) = 0 then
    raise exception 'RÉSERVATION VIDE';
  end if;

  select coalesce(l->>'nom', l->>'grume_id', '?') into prise
    from jsonb_array_elements(new.grumes) l
   where not exists (select 1 from grumes g where g.id::text = l->>'grume_id'
                        and g.commune_code = new.commune_code and g.essence = new.essence)
   limit 1;
  if found then raise exception 'GRUME INTROUVABLE : %', prise; end if;

  select coalesce(l->>'nom', l->>'grume_id') into prise
    from jsonb_array_elements(new.grumes) l
   where exists (select 1 from extractions e where e.commune_code = new.commune_code
                    and e.grumes_keys ? ((l->>'grume_id') || '_0'))
   limit 1;
  if found then raise exception 'GRUME DÉJÀ SORTIE : %', prise; end if;

  select coalesce(l->>'nom', l->>'grume_id') into prise
    from jsonb_array_elements(new.grumes) l
   where exists (select 1 from reservations r cross join lateral jsonb_array_elements(r.grumes) g
                  where r.commune_code = new.commune_code and r.id <> new.id
                    and g->>'grume_id' = l->>'grume_id')
   limit 1;
  if found then raise exception 'GRUME DÉJÀ RÉSERVÉE : %', prise; end if;

  for ligne in
    select s->>'cle' as cle, sum((s->>'quantite')::numeric) as q
      from jsonb_array_elements(new.produits) s group by s->>'cle'
  loop
    if ligne.cle is null or ligne.cle !~ '^[0-9a-f-]{36}_[0-9]+$'
       or ligne.q is null or ligne.q <= 0 or ligne.q <> floor(ligne.q) then
      raise exception 'PRODUIT INVALIDE';
    end if;
    select (e.produits -> split_part(ligne.cle, '_', 2)::int ->> 'quantite')::numeric as q into src
      from extractions e
     where e.id = split_part(ligne.cle, '_', 1)::uuid and e.commune_code = new.commune_code
       and e.type_sortie = 'sciage' and e.essence = new.essence;
    if src.q is null then raise exception 'PRODUIT INTROUVABLE : %', ligne.cle; end if;
    select src.q - coalesce(sum((s->>'quantite')::numeric), 0) into libre
      from extractions x cross join lateral jsonb_array_elements(x.produits) s
     where x.commune_code = new.commune_code and x.type_sortie = 'produit' and s->>'cle' = ligne.cle;
    libre := libre - pieces_reservees(new.commune_code, ligne.cle, new.id);
    if ligne.q > libre then
      raise exception 'PRODUIT DÉJÀ RÉSERVÉ : il reste % (demande : %)', greatest(libre, 0), ligne.q;
    end if;
  end loop;
  return new;
end;
$$;
create trigger trg_verifier_nouvelle_reservation before insert on public.reservations
  for each row execute function public.verifier_nouvelle_reservation();

-- Verrou 2 : le bois réservé ne sort que pour son projet. Le sciage passe.
create function public.verifier_bois_reserve_projet()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  prise text;
  ligne record;
  reste numeric;
begin
  if coalesce(new.type_sortie, '') = 'sciage' then return new; end if;

  if jsonb_typeof(new.grumes_keys) = 'array' and jsonb_array_length(new.grumes_keys) > 0 then
    perform pg_advisory_xact_lock(hashtext('cles|' || new.commune_code));
    select coalesce(g->>'nom', g->>'grume_id') into prise
      from reservations r cross join lateral jsonb_array_elements(r.grumes) g
     where r.commune_code = new.commune_code and r.id is distinct from new.reservation_id
       and new.grumes_keys ? ((g->>'grume_id') || '_0')
     limit 1;
    if found then raise exception 'GRUME RÉSERVÉE POUR UN PROJET : %', prise; end if;
  end if;

  if new.type_sortie = 'produit' and jsonb_typeof(new.produits) = 'array' then
    perform pg_advisory_xact_lock(hashtext('produits|' || new.commune_code));
    for ligne in
      select s->>'cle' as cle, sum((s->>'quantite')::numeric) as q
        from jsonb_array_elements(new.produits) s group by s->>'cle'
    loop
      select (e.produits -> split_part(ligne.cle, '_', 2)::int ->> 'quantite')::numeric
             - coalesce((select sum((s->>'quantite')::numeric)
                           from extractions x cross join lateral jsonb_array_elements(x.produits) s
                          where x.commune_code = new.commune_code and x.type_sortie = 'produit'
                            and s->>'cle' = ligne.cle), 0)
        into reste
        from extractions e
       where e.id = split_part(ligne.cle, '_', 1)::uuid and e.commune_code = new.commune_code
         and e.type_sortie = 'sciage';
      if ligne.q > reste - pieces_reservees(new.commune_code, ligne.cle, new.reservation_id) then
        raise exception 'PRODUIT RÉSERVÉ POUR UN PROJET';
      end if;
    end loop;
  end if;
  return new;
end;
$$;
-- « zz » : passe après les verrous existants, dont les messages restent les mêmes
create trigger trg_zz_verifier_bois_reserve before insert on public.extractions
  for each row execute function public.verifier_bois_reserve_projet();

-- Verrou 3 : une grume réservée ne se supprime pas
create function public.refuser_suppression_grume_reservee()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from reservations r cross join lateral jsonb_array_elements(r.grumes) g
              where r.commune_code = old.commune_code and g->>'grume_id' = old.id::text) then
    raise exception 'GRUME RÉSERVÉE POUR UN PROJET : %', coalesce(old.nom, old.id::text);
  end if;
  return old;
end;
$$;
create trigger trg_grume_reservee_non_supprimee before delete on public.grumes
  for each row execute function public.refuser_suppression_grume_reservee();

-- Métropole : ce qui est réservé ailleurs n'est pas à proposer (sans nom de projet)
create function public.bois_reserve_partage()
returns table(grume_id uuid, cle text, quantite numeric)
language sql stable security definer set search_path to 'public' as $$
  select (g->>'grume_id')::uuid, null::text, null::numeric
    from reservations r cross join lateral jsonb_array_elements(r.grumes) g
   where not commune_de_test(r.commune_code)
  union all
  select null, e.id::text || '_' || (p.ord - 1),
         pieces_reservees(e.commune_code, e.id::text || '_' || (p.ord - 1), null)
    from extractions e cross join lateral jsonb_array_elements(e.produits) with ordinality p(elem, ord)
   where e.type_sortie = 'sciage' and jsonb_typeof(e.produits) = 'array'
     and not commune_de_test(e.commune_code)
     and pieces_reservees(e.commune_code, e.id::text || '_' || (p.ord - 1), null) > 0;
$$;
revoke execute on function public.verifier_nouvelle_reservation() from public, anon, authenticated;
revoke execute on function public.verifier_bois_reserve_projet() from public, anon, authenticated;
revoke execute on function public.refuser_suppression_grume_reservee() from public, anon, authenticated;
