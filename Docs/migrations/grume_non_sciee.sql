-- Une grume non sciée redevient une grume du stock comme les autres.
-- Décision du porteur, 27 décembre 2026 : à la clôture, elle retourne au stock
-- ou elle est supprimée définitivement.
--
-- Avant : une grume passée par une campagne ne pouvait plus jamais être corrigée
-- ni supprimée, même si la campagne était clôturée sans l'avoir sciée.
-- Après : seule une campagne EN COURS la retient. Une grume sortie du stock
-- (sciée, donnée) reste protégée.
--
-- Mêmes noms, mêmes paramètres, mêmes réponses : les versions en cache
-- continuent de fonctionner. Rejouable sans risque. Aucune donnée n'est touchée.

CREATE OR REPLACE FUNCTION public.corriger_grume(p_id uuid, p_essence text, p_provenance text, p_cause text, p_date_abattage date, p_repere text, p_longueur numeric, p_diametre numeric, p_etat text, p_debit_externe boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  cc  text := public.get_commune_code();
  n   int;
  vol numeric;
begin
  if cc = '' then raise exception 'NON CONNECTÉ'; end if;
  if coalesce(trim(p_essence), '') = '' or coalesce(trim(p_provenance), '') = ''
     or coalesce(trim(p_cause), '') = '' then
    raise exception 'CHAMP MANQUANT';
  end if;
  if p_etat is null or p_etat not in ('standard', 'exceptionnelle', 'mauvais_etat') then
    raise exception 'ÉTAT INVALIDE';
  end if;
  if p_longueur is null or p_longueur <= 0 or p_longueur > 20
     or p_diametre is null or p_diametre <= 0 or p_diametre > 200 then
    raise exception 'MESURES INVALIDES';
  end if;
  if p_date_abattage is not null
     and (p_date_abattage > current_date or p_date_abattage < date '2000-01-01') then
    raise exception 'DATE INVALIDE';
  end if;

  -- Même verrou que la création d'une campagne : les deux ne se croisent pas
  perform pg_advisory_xact_lock(hashtext('cles|' || cc));

  if exists (select 1 from public.campagnes c
              cross join lateral jsonb_array_elements(c.lignes) l
              where c.commune_code = cc and l->>'grume_id' = p_id::text
                -- Campagne clôturée : la grume non sciée est revenue au stock
                and not exists (select 1 from public.extractions s where s.campagne_id = c.id)) then
    raise exception 'GRUME DANS UNE CAMPAGNE';
  end if;
  if exists (select 1 from public.extractions e
              where e.commune_code = cc and e.grumes_keys ? (p_id::text || '_0')) then
    raise exception 'GRUME DÉJÀ SORTIE';
  end if;

  vol := round((pi() * power(p_diametre / 200.0, 2) * p_longueur)::numeric, 3);

  update public.grumes set
    essence       = trim(p_essence),
    provenance    = trim(p_provenance),
    cause         = trim(p_cause),
    date_abattage = p_date_abattage,
    annee         = case when p_date_abattage is null then 'Inconnue'
                         else to_char(p_date_abattage, 'YYYY') end,
    repere        = nullif(trim(coalesce(p_repere, '')), ''),
    grumes        = jsonb_build_array(jsonb_build_object('longueur', p_longueur, 'diametre', p_diametre)),
    nb_grumes     = 1,
    vol_brut      = vol,
    vol_utile     = vol,
    etat          = p_etat,
    debit_externe = coalesce(p_debit_externe, false)
  where id = p_id and commune_code = cc;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'GRUME INTROUVABLE'; end if;
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.supprimer_grume(p_id uuid, p_source text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  cc text := public.get_commune_code();
  g  public.grumes%rowtype;
begin
  if cc = '' then raise exception 'NON CONNECTÉ'; end if;

  -- Même verrou que la création d'une campagne et la correction
  perform pg_advisory_xact_lock(hashtext('cles|' || cc));

  select * into g from public.grumes where id = p_id and commune_code = cc for update;
  if not found then raise exception 'GRUME INTROUVABLE'; end if;

  if exists (select 1 from public.campagnes c
              cross join lateral jsonb_array_elements(c.lignes) l
              where c.commune_code = cc and l->>'grume_id' = p_id::text
                -- Campagne clôturée : la grume non sciée est revenue au stock
                and not exists (select 1 from public.extractions s where s.campagne_id = c.id)) then
    raise exception 'GRUME DANS UNE CAMPAGNE';
  end if;
  if exists (select 1 from public.extractions e
              where e.commune_code = cc and e.grumes_keys ? (p_id::text || '_0')) then
    raise exception 'GRUME DÉJÀ SORTIE';
  end if;

  insert into public.grumes_supprimees (grume_id, commune_code, nom, essence, vol_utile, donnees, source)
  values (g.id, cc, g.nom, g.essence, g.vol_utile, to_jsonb(g),
          case when p_source in ('mobile', 'bureau') then p_source else null end);
  delete from public.grumes where id = p_id and commune_code = cc;
  return true;
end;
$function$;
