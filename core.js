// core.js — Noyau métier DURAMEN
// Signatures figées : ne jamais modifier ces fonctions, seulement en ajouter.

var DuramenCore = (function () {

  // Dictionnaire des essences : delta de débit recommandé, usage, couleur CSS
  // Clés avec accents — obligatoire pour correspondre aux valeurs du formulaire
  var ESSENCES_INFO = {
    'Aulne':             { delta: 20, usage: 'Ébénisterie, tournage',               color: 'ec-aulne' },
    'Cèdre':             { delta: 17, usage: 'Bardage, menuiserie, coffres',        color: 'ec-cedre' },
    'Châtaignier':       { delta: 18, usage: 'Piquets, charpente, lambris',         color: 'ec-chataignier' },
    'Chêne':             { delta: 20, usage: 'Mobilier, parquet, charpente',        color: 'ec-chene' },
    'Chêne des marais':  { delta: 20, usage: 'Mobilier, parquet',                   color: 'ec-chene-marais' },
    'Chêne rouge':       { delta: 20, usage: 'Mobilier, parquet, menuiserie int.',  color: 'ec-chene-rouge' },
    'Cyprès':            { delta: 17, usage: 'Menuiserie ext., bardage',            color: 'ec-cypres' },
    'Douglas':           { delta: 16, usage: 'Charpente, bardage, terrasse',        color: 'ec-douglas' },
    'Épicéa':            { delta: 17, usage: 'Charpente légère, coffrage',          color: 'ec-epicea' },
    'Frêne':             { delta: 20, usage: 'Manches outils, parquet',             color: 'ec-frene' },
    'Hêtre':             { delta: 22, usage: 'Ameublement, jouets, parquet',        color: 'ec-hetre' },
    'Mélèze':            { delta: 16, usage: 'Bardage, terrasse, ext. résistant',   color: 'ec-meleze' },
    'Merisier':          { delta: 25, usage: 'Ébénisterie fine, veneer',            color: 'ec-merisier' },
    'Noyer':             { delta: 25, usage: 'Ébénisterie, mobilier luxe',          color: 'ec-noyer' },
    'Peuplier':          { delta: 22, usage: 'Caisserie, contrepl.',                color: 'ec-peuplier' },
    'Pin':               { delta: 18, usage: 'Charpente, menuiserie int.',          color: 'ec-pin-m' },
    'Platane':           { delta: 20, usage: 'Ébénisterie, parquet, lambris',       color: 'ec-platane' },
    'Robinier (Acacia)': { delta: 15, usage: 'Poteaux, terrasse, ext.',             color: 'ec-robinier' },
    'Séquoia':           { delta: 15, usage: 'Bardage, mobilier jardin',            color: 'ec-sequoia' },
    'Tilleul':           { delta: 22, usage: 'Sculpture, lutherie, jouets',         color: 'ec-tilleul' },
    'Autre':             { delta: 20, usage: 'Usage à définir',                     color: 'ec-autre' }
  };

  // Épaisseur du trait de scie, en mm (constante métier)
  var TRAIT_SCIE_MM = 3;

  // Rendement géométrique du débit en planches (constante métier, 50 %)
  var RENDEMENT_GEOM = 0.5;

  // Ordre d'affichage des essences : les plus présentes sur le territoire
  // d'abord, puis ordre alphabétique. « Autre » reste en dernier.
  var ESSENCES_ORDRE = [
    'Chêne', 'Chêne rouge', 'Frêne', 'Platane', 'Pin', 'Chêne des marais', 'Cèdre',
    'Aulne', 'Châtaignier', 'Cyprès', 'Douglas', 'Épicéa', 'Hêtre', 'Mélèze',
    'Merisier', 'Noyer', 'Peuplier', 'Robinier (Acacia)', 'Séquoia', 'Tilleul',
    'Autre'
  ];

  // Préfixe des noms de grume par commune (ex. VER-0001).
  // VER, BOU, NAN, ORV, SEB et NM fixés par le porteur de projet ;
  // les autres : 3 lettres, sans article ni « Saint », toutes différentes.
  var PREFIXES_COMMUNES = {
    'Basse-Goulaine': 'BAS', 'Bouaye': 'BOA', 'Bouguenais': 'BOU',
    'Brains': 'BRA', 'Carquefou': 'CAR', 'Couëron': 'COU', 'Indre': 'IND',
    'La Chapelle-sur-Erdre': 'CHA', 'La Montagne': 'MON', 'Le Pellerin': 'PEL',
    'Les Sorinières': 'SOR', 'Mauves-sur-Loire': 'MAU', 'Nantes': 'NAN',
    'Nantes Métropole': 'NM', 'Orvault': 'ORV', 'Rezé': 'REZ',
    'Saint-Aignan-Grandlieu': 'AIG', 'Saint-Herblain': 'HER',
    'Saint-Jean-de-Boiseau': 'JEA', 'Saint-Léger-les-Vignes': 'LEG',
    'Saint-Sébastien-sur-Loire': 'SEB', 'Sainte-Luce-sur-Loire': 'LUC',
    'Sautron': 'SAU', 'Thouaré-sur-Loire': 'THO', 'Tronc Commun': 'TC',
    'Vertou': 'VER'
  };

  // Préfixe d'une commune ; à défaut, ses 3 premières lettres en majuscules.
  function prefixeCommune(nomCommune) {
    if (PREFIXES_COMMUNES[nomCommune]) return PREFIXES_COMMUNES[nomCommune];
    return String(nomCommune || '').normalize('NFD').replace(/[^A-Za-z]/g, '')
      .slice(0, 3).toUpperCase();
  }

  // ─── Stock disponible par essence ────────────────────────────────────────
  // Lit les tableaux globaux `lots` et `extractions` (gérés par app.js)
  // Signature figée — ne jamais modifier
  function getStock() {
    var lotsData = (typeof lots !== 'undefined') ? lots : [];
    var extsData = (typeof extractions !== 'undefined') ? extractions : [];
    var stock = {};
    lotsData.forEach(function (l) {
      if (!stock[l.essence]) stock[l.essence] = {
        entree: 0, sorti: 0, dispo: 0, nbLots: 0, nbGrumes: 0,
        color: (ESSENCES_INFO[l.essence] || { color: 'ec-autre' }).color,
        usages: []
      };
      stock[l.essence].entree   += l.vol_utile || 0;
      stock[l.essence].nbLots   += 1;
      stock[l.essence].nbGrumes += l.nb_grumes || 0;
      if (l.usage && stock[l.essence].usages.indexOf(l.usage) === -1)
        stock[l.essence].usages.push(l.usage);
    });
    extsData.forEach(function (e) {
      if (stock[e.essence]) stock[e.essence].sorti += e.volume;
    });
    Object.keys(stock).forEach(function (k) {
      stock[k].dispo = Math.max(0, stock[k].entree - stock[k].sorti);
    });
    return stock;
  }

  // ─── Historique immuable ─────────────────────────────────────────────────
  // Signature figée — ne jamais modifier
  function getHistorique() {
    return lots.slice();
  }

  // ─── Entrée en stock ─────────────────────────────────────────────────────
  // Signature figée — ne jamais modifier
  function entree(lot) {
    lots.push(lot);
  }

  // ─── Sortie de stock ─────────────────────────────────────────────────────
  // Signature figée — ne jamais modifier
  function sortie(extraction) {
    extractions.push(extraction);
  }

  // ─── Validation d'une entrée ─────────────────────────────────────────────
  // Retourne { ok: boolean, erreur: string }
  // Signature figée — ne jamais modifier
  function validerEntree(lot) {
    if (!lot.nom || !lot.nom.trim())
      return { ok: false, erreur: 'Le nom du lot est obligatoire.' };
    if (!lot.essence)
      return { ok: false, erreur: "L'essence est obligatoire." };
    if (!lot.cause)
      return { ok: false, erreur: "La cause d'abattage est obligatoire." };
    if (!lot.provenance)
      return { ok: false, erreur: 'La provenance est obligatoire.' };
    if (!lot.annee)
      return { ok: false, erreur: "L'année de coupe est obligatoire." };
    if (!lot.usage)
      return { ok: false, erreur: "L'usage prévu est obligatoire." };
    if (!lot.epaisseur || lot.epaisseur <= 0)
      return { ok: false, erreur: "L'épaisseur des planches est obligatoire." };
    if (!lot.nb_grumes || lot.nb_grumes < 1)
      return { ok: false, erreur: 'Au moins une grume est requise.' };
    return { ok: true, erreur: '' };
  }

  // ─── Validation d'une sortie ─────────────────────────────────────────────
  // Retourne { ok: boolean, erreur: string }
  // Signature figée — ne jamais modifier
  function validerSortie(extraction) {
    if (!extraction.essence)
      return { ok: false, erreur: "L'essence est obligatoire." };
    if (!extraction.volume || extraction.volume <= 0)
      return { ok: false, erreur: 'Le volume doit être supérieur à 0.' };
    if (!extraction.usage)
      return { ok: false, erreur: "L'usage est obligatoire." };
    if (!extraction.destination || !extraction.destination.trim())
      return { ok: false, erreur: 'La destination est obligatoire.' };
    var stock = getStock();
    if (!stock[extraction.essence])
      return { ok: false, erreur: 'Essence absente du stock.' };
    if (extraction.volume > stock[extraction.essence].dispo)
      return { ok: false, erreur: 'Volume supérieur au stock disponible ('
        + stock[extraction.essence].dispo.toFixed(3) + ' m³).' };
    return { ok: true, erreur: '' };
  }


  // ═══ Campagne de sciage et stock produits (ajouts du 3 nov. 2026) ═══════
  // Ajouts uniquement : aucune fonction figée n'est modifiée.

  // Durée maximale de stockage en grume avant débit, en jours.
  // Source : tableau FIBOIS « De l'Arbre à la Planche » (< 1 mois, < 6 mois,
  // < 1 an). Essence absente du tableau ou non déterminée : 1 mois, par prudence.
  var DUREE_MAX_GRUME_JOURS = {
    'Aulne': 30, 'Cèdre': 182, 'Charme': 30, 'Châtaignier': 365, 'Chêne': 365,
    'Chêne des marais': 30, 'Chêne rouge': 182, 'Douglas': 182, 'Érable': 30,
    'Frêne': 30, 'Hêtre': 30, 'Marronnier': 30, 'Merisier': 182, 'Noyer': 182,
    'Peuplier': 30, 'Pin': 30, 'Platane': 30, 'Robinier (Acacia)': 365,
    'Tilleul': 30
  };
  var DUREE_MAX_GRUME_DEFAUT = 30;

  // Badge orange à partir de 75 % du délai écoulé, rouge au-delà du délai
  var SEUIL_ALERTE_DEBIT = 0.75;

  // Épaisseurs standard proposées au débit, en mm (décision du porteur,
  // 4 nov. 2026). Toute autre épaisseur passe par le champ « Autre ».
  var EPAISSEURS_PLOT = [27, 34, 41, 54];
  var EPAISSEUR_AUTRE_MIN = 10;
  var EPAISSEUR_AUTRE_MAX = 150;

  // Séchage à l'air : 1 cm par an et par face (dicton de la filière, décision
  // du porteur du 4 nov. 2026). Le bois sèche par ses 4 faces ; les deux
  // faces opposées de la plus petite cote se rejoignent au cœur, soit
  // 2 cm de cote par an → 0,5 an par cm (27 mm ≈ 16 mois).
  // Information seulement : un produit en séchage peut être sorti.
  var SECHAGE_ANS_PAR_CM = 0.5;

  var JOUR_MS = 86400000;

  function dureeMaxGrume(essence) {
    return DUREE_MAX_GRUME_JOURS[essence] || DUREE_MAX_GRUME_DEFAUT;
  }

  // Longueur (m) et diamètre (cm) d'une grume enregistrée
  function mesuresGrume(grume) {
    var m = (grume && grume.grumes && grume.grumes[0]) || {};
    return { longueur: parseFloat(m.longueur) || 0, diametre: parseFloat(m.diametre) || 0 };
  }

  // Urgence de débit d'une grume, à partir de sa date de saisie.
  // Retourne { niveau: 'ok' | 'alerte' | 'depasse', dateLimite, joursRestants }
  function urgenceDebit(grume, maintenant) {
    var now    = maintenant ? new Date(maintenant) : new Date();
    var jours  = dureeMaxGrume(grume.essence);
    var debut  = new Date(grume.date_iso || grume.created_at || now);
    var limite = new Date(debut.getTime() + jours * JOUR_MS);
    var ratio  = (now - debut) / (jours * JOUR_MS);
    return {
      niveau:        ratio >= 1 ? 'depasse' : (ratio >= SEUIL_ALERTE_DEBIT ? 'alerte' : 'ok'),
      dateLimite:    limite,
      joursRestants: Math.ceil((limite - now) / JOUR_MS),
      ratio:         ratio
    };
  }

  // Estimation d'un débit demandé (approximation pour la feuille de débit).
  // choix = { type: 'plot' | 'avive', epaisseur_mm, largeur_mm (avivé) }
  // Plot   : nombre de planches = diamètre ÷ (épaisseur + trait de scie)
  // Avivé  : volume utile (rendement 50 %) ÷ volume d'une pièce
  // Retourne { quantite, volume } (volume en m³)
  function estimerDebit(grume, choix) {
    var m = mesuresGrume(grume);
    var e = parseFloat(choix && choix.epaisseur_mm) || 0;
    var t = TRAIT_SCIE_MM;
    if (e <= 0 || m.diametre <= 0 || m.longueur <= 0) return { quantite: 0, volume: 0 };
    var vBrut  = Math.PI * Math.pow(m.diametre / 200, 2) * m.longueur;
    var vUtile = vBrut * RENDEMENT_GEOM * (e / (e + t));
    if (choix.type === 'avive') {
      var l = parseFloat(choix.largeur_mm) || 0;
      if (l <= 0) return { quantite: 0, volume: 0 };
      var vPiece = (e / 1000) * (l / 1000) * m.longueur;
      var q = Math.floor(vUtile / vPiece);
      return { quantite: q, volume: q * vPiece };
    }
    return { quantite: Math.floor(m.diametre / ((e + t) / 10)), volume: vUtile };
  }

  // Volume (m³) d'un produit réellement obtenu.
  // produit = { type, epaisseur_mm, largeur_mm, longueur_m, quantite }
  // Avivé : épaisseur × largeur × longueur × quantité.
  // Plot  : largeur des planches variable → volume moyen d'une planche du
  //         plot estimé, × quantité réelle, ramené à la longueur réelle.
  function volumeProduit(produit, grume) {
    var q = parseFloat(produit.quantite) || 0;
    var e = parseFloat(produit.epaisseur_mm) || 0;
    var L = parseFloat(produit.longueur_m) || 0;
    if (q <= 0 || e <= 0 || L <= 0) return 0;
    if (produit.type === 'avive') {
      return q * (e / 1000) * ((parseFloat(produit.largeur_mm) || 0) / 1000) * L;
    }
    var m   = mesuresGrume(grume);
    var est = estimerDebit(grume, { type: 'plot', epaisseur_mm: e });
    if (!est.quantite || m.longueur <= 0) return 0;
    return est.volume / est.quantite * q * (L / m.longueur);
  }

  // Plus petite cote d'un produit, en mm (c'est elle qui fixe le séchage)
  function plusPetiteCote(produit) {
    var e = parseFloat(produit.epaisseur_mm) || 0;
    var l = parseFloat(produit.largeur_mm) || 0;
    return (produit.type === 'avive' && l > 0) ? Math.min(e, l) : e;
  }

  // Date à partir de laquelle un produit est « sec à l'air »
  function dateSecAir(dateSciage, produit) {
    var cm = plusPetiteCote(produit) / 10;
    return new Date(new Date(dateSciage).getTime() + cm * SECHAGE_ANS_PAR_CM * 365.25 * JOUR_MS);
  }

  // Clés des grumes déjà sorties du stock (sciage, grume brute, débit)
  function clesGrumesSorties() {
    var extsData = (typeof extractions !== 'undefined') ? extractions : [];
    var cles = {};
    extsData.forEach(function (ex) {
      (ex.grumes_keys || []).forEach(function (k) { cles[k] = true; });
    });
    return cles;
  }

  // Grumes encore en stock brut (au moins une grume du lot non sortie)
  function getGrumesEnStock() {
    var lotsData = (typeof lots !== 'undefined') ? lots : [];
    var sorties  = clesGrumesSorties();
    return lotsData.filter(function (l) {
      if (!l.grumes || l.grumes.length === 0) return false;
      return l.grumes.some(function (g, gi) { return !sorties[l.id + '_' + gi]; });
    });
  }

  // Stock produits : lignes issues des sciages, moins les sorties de produits.
  // Clé d'un produit = id de l'extraction « sciage » + '_' + position.
  function getStockProduits() {
    var extsData = (typeof extractions !== 'undefined') ? extractions : [];
    var sortis = {};
    extsData.forEach(function (ex) {
      if (ex.type_sortie !== 'produit' || !Array.isArray(ex.produits)) return;
      ex.produits.forEach(function (s) {
        sortis[s.cle] = (sortis[s.cle] || 0) + (parseFloat(s.quantite) || 0);
      });
    });
    var lignes = [];
    extsData.forEach(function (ex) {
      if (ex.type_sortie !== 'sciage' || !Array.isArray(ex.produits)) return;
      ex.produits.forEach(function (p, i) {
        var cle   = ex.id + '_' + i;
        var q     = parseFloat(p.quantite) || 0;
        var reste = q - (sortis[cle] || 0);
        if (reste <= 0) return;
        lignes.push({
          cle:           cle,
          essence:       ex.essence,
          grume_nom:     p.grume_nom || '',
          type:          p.type,
          epaisseur_mm:  p.epaisseur_mm,
          largeur_mm:    p.largeur_mm,
          longueur_m:    p.longueur_m,
          quantite:      q,
          restant:       reste,
          volumeRestant: q > 0 ? (parseFloat(p.volume) || 0) * reste / q : 0,
          dateSciage:    ex.date_iso,
          dateSecAir:    dateSecAir(ex.date_iso, p)
        });
      });
    });
    return lignes;
  }


  // Vérifie une sortie de produits sciés avant envoi.
  // selection = [{ cle, quantite }] ; retourne { ok, erreur }
  function validerSortieProduits(selection) {
    if (!selection || selection.length === 0)
      return { ok: false, erreur: 'Choisissez au moins un produit.' };
    var stock = {};
    getStockProduits().forEach(function (l) { stock[l.cle] = l; });
    var cumul = {};
    for (var i = 0; i < selection.length; i++) {
      var s = selection[i];
      var q = parseFloat(s.quantite);
      if (!(q > 0) || Math.floor(q) !== q)
        return { ok: false, erreur: 'Quantité invalide : nombre entier de pièces attendu.' };
      var l = stock[s.cle];
      if (!l) return { ok: false, erreur: 'Un produit choisi n\'est plus en stock.' };
      cumul[s.cle] = (cumul[s.cle] || 0) + q;
      if (cumul[s.cle] > l.restant)
        return { ok: false, erreur: 'Il ne reste que ' + l.restant + ' pièce(s) de ce produit ('
          + l.essence + ', ' + l.epaisseur_mm + ' mm).' };
    }
    return { ok: true, erreur: '' };
  }

  // ═══ Saisie a posteriori et marquage différé (ajouts du 4 nov. 2026) ═════
  // Ajouts uniquement : aucune fonction existante n'est modifiée.

  // Le numéro peint ou étiqueté sur la grume compte 5 chiffres
  var NUMERO_GRUME_CHIFFRES = 5;
  var VALEUR_INCONNUE = 'Inconnue';

  // Numéro tapé par l'agent → numéro sur 5 chiffres, zéros ajoutés devant.
  // « 42 » → « 00042 ». Retourne '' si la saisie est vide, trop longue ou nulle.
  function formaterNumeroGrume(saisie) {
    var s = String(saisie || '').replace(/\D/g, '');
    if (!s || s.length > NUMERO_GRUME_CHIFFRES || parseInt(s, 10) === 0) return '';
    return ('00000' + s).slice(-NUMERO_GRUME_CHIFFRES);
  }

  // Numéro (entier) d'un nom de grume : « VER-00042 » → 42. null si sans numéro.
  // Sert à repérer un doublon même entre ancien format (4 chiffres) et nouveau.
  function numeroDeNom(nom) {
    var m = /-(\d+)$/.exec(String(nom || ''));
    return m ? parseInt(m[1], 10) : null;
  }

  // Une grume saisie sans étiquette n'a pas encore de nom
  function estNumerotee(grume) {
    return !!(grume && grume.nom && String(grume.nom).trim());
  }

  // Date d'abattage inconnue : marquée « Inconnue » à la saisie
  function abattageInconnu(grume) {
    return !grume.date_abattage && grume.annee === VALEUR_INCONNUE;
  }

  // Urgence de débit, à partir de la date d'abattage quand elle est connue
  // (grume saisie après coup). Ancienne grume : date de saisie, comme avant.
  // Date inconnue : traitée comme délai dépassé, par prudence.
  // Retourne le même objet que urgenceDebit, plus { inconnue: bool }.
  function urgenceDebitGrume(grume, maintenant) {
    if (abattageInconnu(grume)) {
      return { niveau: 'depasse', dateLimite: null, joursRestants: 0, ratio: 2, inconnue: true };
    }
    var base = grume.date_abattage
      ? { essence: grume.essence, date_iso: grume.date_abattage + 'T12:00:00' }
      : grume;
    var u = urgenceDebit(base, maintenant);
    u.inconnue = false;
    return u;
  }

  // Une grume peut-elle partir au débit (campagne de sciage) ?
  // Sans numéro, le lien entre les planches et leur grume serait perdu.
  function validerDebitGrume(grume) {
    if (!estNumerotee(grume))
      return { ok: false, erreur: 'Attribuez un numéro à cette grume avant de la débiter.' };
    return { ok: true, erreur: '' };
  }

  // ═══ Plusieurs épaisseurs dans une même grume (ajouts du 4 nov. 2026) ═══
  // Ajouts uniquement : aucune fonction existante n'est modifiée.
  // Un débit demandé = { type: 'plot' | 'avive', epaisseur_mm, largeur_mm, quantite }

  // Épaisseur acceptée dans le champ « Autre » ?
  function epaisseurValide(e) {
    var v = parseFloat(e);
    return v >= EPAISSEUR_AUTRE_MIN && v <= EPAISSEUR_AUTRE_MAX;
  }

  // Volume (m³) d'un débit demandé, sur toute la longueur de la grume
  function volumeDebitDemande(grume, debit) {
    var m = mesuresGrume(grume);
    return volumeProduit({
      type: debit.type, epaisseur_mm: debit.epaisseur_mm, largeur_mm: debit.largeur_mm,
      longueur_m: m.longueur, quantite: debit.quantite
    }, grume);
  }

  // Part du diamètre (en cm) prise par les planches des débits en plot :
  // nombre de planches × (épaisseur + trait de scie). Sert à vérifier que
  // les épaisseurs demandées tiennent dans la grume.
  function diametreUtilisePlots(debits) {
    var mm = (debits || []).reduce(function (s, d) {
      if (d.type !== 'plot') return s;
      return s + (parseFloat(d.quantite) || 0) * ((parseFloat(d.epaisseur_mm) || 0) + TRAIT_SCIE_MM);
    }, 0);
    return mm / 10;
  }

  // Nombre de planches d'une épaisseur qui tiennent dans le diamètre
  // restant, une fois les autres débits en plot servis
  function planchesPossibles(grume, debits, index) {
    var d = debits[index];
    var e = parseFloat(d && d.epaisseur_mm) || 0;
    if (e <= 0) return 0;
    var autres = debits.filter(function (x, i) { return i !== index; });
    var resteCm = mesuresGrume(grume).diametre - diametreUtilisePlots(autres);
    return Math.max(0, Math.floor(resteCm / ((e + TRAIT_SCIE_MM) / 10)));
  }

  // ═══ Corriger une grume après coup (ajout du 19 nov. 2026) ═══
  // Ajout uniquement : aucune fonction existante n'est modifiée.
  // Tout se corrige sauf le numéro, tant que la grume n'est dans aucune
  // campagne de sciage et n'est pas sortie du stock. La base refait la
  // même vérification (fonction corriger_grume dans Supabase).
  function validerCorrectionGrume(grume) {
    if (!grume || !grume.id) return { ok: false, erreur: 'Grume introuvable.' };
    var campData = (typeof campagnes !== 'undefined') ? campagnes : [];
    var enCampagne = campData.some(function (c) {
      return (c.lignes || []).some(function (l) { return l.grume_id === grume.id; });
    });
    if (enCampagne)
      return { ok: false, erreur: 'Cette grume est dans une campagne de sciage : elle ne se corrige plus.' };
    if (clesGrumesSorties()[grume.id + '_0'])
      return { ok: false, erreur: 'Cette grume est sortie du stock : elle ne se corrige plus.' };
    return { ok: true, erreur: '' };
  }

  // ═══ Grumes à part et débit externe (ajouts du 24 nov. 2026) ═══
  // Ajouts uniquement : aucune fonction existante n'est modifiée.

  // État d'une grume : où la ranger. Codes enregistrés dans la base (colonne etat).
  var ETATS_GRUME = [
    ['standard',       'Standard'],
    ['exceptionnelle', 'Exceptionnelle'],
    ['mauvais_etat',   'Mauvais état']
  ];
  function libelleEtatGrume(code) {
    for (var i = 0; i < ETATS_GRUME.length; i++) if (ETATS_GRUME[i][0] === code) return ETATS_GRUME[i][1];
    return 'Standard';
  }
  // Grume à stocker à part (exceptionnelle ou en mauvais état) ?
  function grumeAPart(grume) {
    return !!grume && (grume.etat === 'exceptionnelle' || grume.etat === 'mauvais_etat');
  }

  // Diamètre maximal au gros bout pour la scierie mobile. La valeur réelle
  // vient de la base (table reglages) ; celle-ci sert sans réseau.
  var DIAMETRE_GROS_BOUT_MAX_DEFAUT = 80;
  // On mesure le Ø médian. Le gros bout est plus large : à partir de
  // (limite − 20 cm) de Ø médian, l'agent dit si le gros bout dépasse la limite.
  var ECART_QUESTION_GROS_BOUT = 20;

  // Que faire pour ce Ø médian ? 'non' : sous le seuil, rien à demander ;
  // 'question' : l'agent répond oui/non ; 'oui' : débit externe d'office.
  function questionGrosBout(diametreMedian, limite) {
    var lim = parseFloat(limite) || DIAMETRE_GROS_BOUT_MAX_DEFAUT;
    var d   = parseFloat(diametreMedian) || 0;
    if (d >= lim) return 'oui';
    if (d >= lim - ECART_QUESTION_GROS_BOUT) return 'question';
    return 'non';
  }

  // Comparer deux noms sans tenir compte des accents, majuscules et espaces :
  // « érable », « Erable » et « ÉRABLE » sont le même nom.
  function cleNom(texte) {
    return String(texte || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // Règle du 24 nov. 2026 (remplace la question sur le gros bout) : à partir
  // de la limite, mesurée sur le Ø médian, la grume est trop grosse pour la
  // scierie mobile. Son débit est externalisé. Aucune question à l'agent.
  function debitExternalise(diametre, limite) {
    var lim = parseFloat(limite) || DIAMETRE_GROS_BOUT_MAX_DEFAUT;
    return (parseFloat(diametre) || 0) >= lim;
  }

  // ═══ Bois réservé pour un projet (ajouts du 24 déc. 2026) ═══
  // Ajouts uniquement : aucune fonction existante n'est modifiée.
  // `reservations` (table Supabase) : { id, projet, lieu, essence, volume_besoin,
  // epaisseur_mm, grumes: [{grume_id, nom}], produits: [{cle, quantite}] }.
  // Une grume réservée garde son projet au sciage : toutes ses planches lui
  // restent. La base applique les mêmes règles et tranche en dernier.

  // Ce qui reste réservé, réservation par réservation (les terminées sont omises) :
  // [{ reservation, grumes: [grume], produits: [{ ligne, quantite }] }]
  function getReservations() {
    var res      = (typeof reservations !== 'undefined') ? (reservations || []) : [];
    if (res.length === 0) return [];
    var lotsData = (typeof lots !== 'undefined') ? lots : [];
    var extsData = (typeof extractions !== 'undefined') ? extractions : [];
    var sorties  = clesGrumesSorties();
    var stock    = getStockProduits();
    var origine  = {};   // id du sciage → clés des grumes sciées
    extsData.forEach(function (ex) { if (ex.type_sortie === 'sciage') origine[ex.id] = ex.grumes_keys || []; });
    var reserveParGrume = {};   // clé de grume → id de réservation
    res.forEach(function (r) {
      (r.grumes || []).forEach(function (g) { reserveParGrume[g.grume_id + '_0'] = r.id; });
    });

    return res.map(function (r) {
      var grumes = (r.grumes || []).map(function (g) {
        return lotsData.find(function (l) { return l.id === g.grume_id; });
      }).filter(function (g) { return g && !sorties[g.id + '_0']; });

      var produits = [];
      stock.forEach(function (l) {
        var titulaire = (origine[l.cle.split('_')[0]] || []).map(function (k) { return reserveParGrume[k]; })
          .find(function (x) { return !!x; });
        if (titulaire) {
          if (titulaire === r.id) produits.push({ ligne: l, quantite: l.restant });
          return;
        }
        var demande = (r.produits || []).reduce(function (s, p) { return s + (p.cle === l.cle ? (parseFloat(p.quantite) || 0) : 0); }, 0);
        if (!demande) return;
        var pris = extsData.reduce(function (s, ex) {
          if (ex.reservation_id !== r.id || !Array.isArray(ex.produits)) return s;
          return s + ex.produits.reduce(function (t, p) { return t + (p.cle === l.cle ? (parseFloat(p.quantite) || 0) : 0); }, 0);
        }, 0);
        var q = Math.min(l.restant, demande - pris);
        if (q > 0) produits.push({ ligne: l, quantite: q });
      });
      return { reservation: r, grumes: grumes, produits: produits };
    }).filter(function (x) { return x.grumes.length > 0 || x.produits.length > 0; });
  }

  // Grumes réservées et encore en stock : id de grume → réservation
  function grumesReservees() {
    var map = {};
    getReservations().forEach(function (x) {
      x.grumes.forEach(function (g) { map[g.id] = x.reservation; });
    });
    return map;
  }

  // Stock de produits encore libre : mêmes lignes que getStockProduits(),
  // `restant` et `volumeRestant` ramenés à ce qui n'est pas réservé.
  function getStockProduitsLibres() {
    var pris = {};
    getReservations().forEach(function (x) {
      x.produits.forEach(function (p) { pris[p.ligne.cle] = (pris[p.ligne.cle] || 0) + p.quantite; });
    });
    return getStockProduits().map(function (l) {
      var libre = Math.max(0, l.restant - (pris[l.cle] || 0));
      return Object.assign({}, l, {
        restant:       libre,
        volumeRestant: l.restant > 0 ? l.volumeRestant * libre / l.restant : 0
      });
    }).filter(function (l) { return l.restant > 0; });
  }

  // Volume de bois scié attendu d'une grume, dans l'épaisseur voulue (plot)
  function volumeScieAttendu(grume, epaisseurMm) {
    return estimerDebit(grume, { type: 'plot', epaisseur_mm: epaisseurMm }).volume;
  }

  // ═══ Fonctions communes au mobile et au bureau (ajouts du 27 déc. 2026) ═══
  // Écrites une seule fois ici, au lieu d'une copie dans chaque version : la
  // règle ne peut plus changer d'un côté sans l'autre.
  // Ajouts uniquement : aucune fonction existante n'est modifiée.

  // Précision des volumes : le millième de m³ (1 dm³), usage de la filière
  // bois (règles de mesurage ATIBT). Tout volume enregistré passe ici.
  function arrondiM3(v) { return Math.round((v || 0) * 1000) / 1000; }

  // Nombre à la française : « 3,50 »
  function formatNb(v, dec) { return (parseFloat(v) || 0).toFixed(dec).replace('.', ','); }

  // Date au format AAAA-MM-JJ, à l'heure de l'appareil. Sans date : aujourd'hui.
  function jourLocalISO(d) {
    var x = d ? new Date(d) : new Date();
    return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
  }

  // Volume d'une grume (m³) : V = π × (d/200)² × L
  function calcVol(d, l) { return Math.PI * Math.pow(d / 200, 2) * l; }

  // Volume d'une sortie, prêt à valider et à enregistrer.
  // Chaque volume est arrondi au millième : la somme des grumes choisies peut
  // différer du stock de quelques millièmes.
  // - La sortie emporte les dernières grumes de l'essence : elle vaut
  //   exactement le stock restant. Le stock tombe à zéro, sans reste.
  // - Sinon, un dépassement de 1 dm³ par grume au plus est ramené au stock.
  function volumeSortie(essence, volume, videEssence) {
    var v = arrondiM3(volume);
    var s = getStock()[essence];
    if (!s) return v;
    if (videEssence) return s.dispo;
    var tolerance = 0.001 * Math.max(1, s.nbGrumes);
    if (v > s.dispo && v - s.dispo <= tolerance) v = s.dispo;
    return v;
  }

  // Volume d'une pièce d'une ligne du stock produits
  function volumePiece(l) { return l.restant > 0 ? (l.volumeRestant || 0) / l.restant : 0; }

  // Une campagne est clôturée dès qu'un sciage y est rattaché (jamais enregistré)
  function campagneCloturee(c) {
    var extsData = (typeof extractions !== 'undefined') ? extractions : [];
    return extsData.some(function (e) { return e.campagne_id === c.id; });
  }
  function campagnesOuvertes() {
    var campData = (typeof campagnes !== 'undefined') ? campagnes : [];
    return campData.filter(function (c) { return !campagneCloturee(c); });
  }
  // Grumes prises par une campagne ouverte : id de grume → campagne
  function grumesADebiter() {
    var map = {};
    campagnesOuvertes().forEach(function (c) {
      (c.lignes || []).forEach(function (l) { map[l.grume_id] = c; });
    });
    return map;
  }
  // Corriger ou supprimer une grume : comme validerCorrectionGrume(), mais une
  // campagne clôturée sans l'avoir sciée ne la retient plus. Elle est revenue au stock.
  function validerRetoucheGrume(grume) {
    if (grume && grume.id && !grumesADebiter()[grume.id] && !clesGrumesSorties()[grume.id + '_0'])
      return { ok: true, erreur: '' };
    return validerCorrectionGrume(grume);
  }

  // Clôture : que devient une grume non sciée ?
  var DEVENIR_NON_SCIEE = [
    ['stock',     'Elle retourne au stock'],
    ['supprimer', 'Elle est supprimée définitivement']
  ];
  // choix : id de grume → { sciee, devenir }. Sans choix, la grume retourne au stock.
  function bilanNonSciees(choix) {
    var bilan = { sciees: [], stock: [], supprimer: [] };
    Object.keys(choix).forEach(function (id) {
      if (choix[id].sciee) bilan.sciees.push(id);
      else bilan[choix[id].devenir === 'supprimer' ? 'supprimer' : 'stock'].push(id);
    });
    return bilan;
  }
  // Lignes de la confirmation, avec le nom de chaque grume supprimée
  function texteNonSciees(bilan, nomDe) {
    var n = bilan.stock.length, s = bilan.supprimer.length;
    return (n ? '\n' + n + (n > 1 ? ' grumes non sciées retournent' : ' grume non sciée retourne') + ' au stock.' : '')
      + (s ? '\nSuppression définitive : ' + bilan.supprimer.map(nomDe).join(', ') + '.' : '');
  }

  // Grumes de la plus urgente à la moins urgente à débiter
  function grumesParUrgence(liste) {
    var now = new Date();
    return liste.slice().sort(function (a, b) {
      return urgenceDebitGrume(b, now).ratio - urgenceDebitGrume(a, now).ratio;
    });
  }

  // Débit demandé d'une ligne de campagne, en toutes lettres
  function texteDemande(l) {
    if (Array.isArray(l.debits) && l.debits.length) {
      return l.debits.map(function (d) {
        var q = ' · ' + d.quantite + (d.type === 'avive' ? ' pièce' : ' planche') + (d.quantite > 1 ? 's' : '');
        return d.type === 'avive'
          ? 'Avivé ' + d.epaisseur_mm + ' × ' + d.largeur_mm + ' mm' + q
          : 'Plot ' + d.epaisseur_mm + ' mm' + q;
      }).join(' + ');
    }
    // Campagnes du 4 nov. 2026 et avant : un seul débit par grume
    var est = l.estimation_quantite ? ' · ~' + l.estimation_quantite + (l.type === 'avive' ? ' pièces' : ' planches') : '';
    if (l.type === 'avive') return 'Avivé · ' + l.epaisseur_mm + ' × ' + l.largeur_mm + ' mm' + est;
    return 'Plot · ' + l.epaisseur_mm + ' mm' + est;
  }
  function texteProduit(p) {
    var lon = formatNb(p.longueur_m, 2) + ' m';
    if (p.type === 'avive') return 'Avivé ' + p.epaisseur_mm + ' × ' + p.largeur_mm + ' mm · ' + lon;
    return 'Plot ' + p.epaisseur_mm + ' mm · ' + lon;
  }

  // Débits demandés pour une grume. Ancien brouillon (un seul débit par
  // grume) : converti en liste d'un débit.
  function debitsDuChoix(ch) {
    if (!Array.isArray(ch.debits)) {
      ch.debits = [{ type: ch.type || 'plot', epaisseur_mm: ch.epaisseur_mm || 27,
                     largeur_mm: ch.largeur_mm || 0, quantite: 0, auto: true }];
    }
    return ch.debits;
  }
  // Quantité calculée par l'app pour les débits non retouchés à la main :
  // en plot, ce qui tient dans le diamètre restant ; en avivé, l'estimation.
  function recalculerDebitsAuto(g, debits) {
    debits.forEach(function (d, i) {
      if (!d.auto) return;
      d.quantite = d.type === 'plot' ? planchesPossibles(g, debits, i) : estimerDebit(g, d).quantite;
    });
  }
  // Produits pré-remplis à la clôture : un par débit demandé
  function produitsDepuisDemande(l) {
    var debits = Array.isArray(l.debits) && l.debits.length ? l.debits
      : [{ type: l.type, epaisseur_mm: l.epaisseur_mm, largeur_mm: l.largeur_mm, quantite: l.estimation_quantite }];
    return debits.map(function (d) {
      return { type: d.type, epaisseur_mm: d.epaisseur_mm, largeur_mm: d.type === 'avive' ? d.largeur_mm : null,
               longueur_m: l.longueur, quantite: d.quantite || 0 };
    });
  }
  function produitValide(p) {
    return p.quantite > 0 && p.epaisseur_mm > 0 && p.longueur_m > 0 && (p.type !== 'avive' || p.largeur_mm > 0);
  }

  // Produits de la métropole (fonction produits_partages de la base), au
  // format de getStockProduits()
  function normaliserProduitsPartages(rows) {
    return (rows || []).map(function (r) {
      return {
        cle: r.cle, commune: r.commune, essence: r.essence, type: r.type,
        epaisseur_mm: r.epaisseur_mm, largeur_mm: r.largeur_mm, longueur_m: r.longueur_m,
        quantite: parseFloat(r.quantite) || 0, restant: parseFloat(r.quantite_restante) || 0,
        volumeRestant: parseFloat(r.volume_restant) || 0, grume_nom: '',
        dateSciage: r.date_sciage,
        dateSecAir: dateSecAir(r.date_sciage, { type: r.type, epaisseur_mm: r.epaisseur_mm, largeur_mm: r.largeur_mm })
      };
    });
  }

  // Choix de provenance et de cause : les mêmes à la saisie et à la correction
  var OPTIONS_PROVENANCE = [
    ['Alignement', 'Alignement urbain'], ['Bosquet', 'Bosquet'],
    ['Forêt', 'Forêt'], ['Haie bocagère', 'Haie bocagère'], ['Parc', 'Parc municipal'],
    ['Autre', 'Autre'], ['Inconnue', 'Inconnue']
  ];
  // « Coupe sécuritaire » retirée le 24 nov. 2026 : ses grumes sont passées
  // en « Coupe sanitaire ». « Autre » ouvre un champ pour écrire la cause.
  var OPTIONS_CAUSE = [
    ['Coupe sanitaire', 'Coupe sanitaire'],
    ['Intempérie', 'Intempérie (tempête, neige…)'],
    ['Aménagement', 'Aménagement urbain'],
    ['Gestion durable', 'Gestion durable'],
    ['Autre', 'Autre'], ['Inconnue', 'Inconnue']
  ];
  var VALEUR_AUTRE = '__autre__';

  // Noms ajoutés par la commune ([{ type, nom }]) → liste d'un type, sans doublon
  function nomsUniques(liste, type) {
    var vus = {}, noms = [];
    liste.forEach(function (n) {
      if (!n || n.type !== type) return;
      var k = cleNom(n.nom);
      if (!k || vus[k]) return;
      vus[k] = true;
      noms.push(n.nom);
    });
    return noms.sort(function (a, b) { return a.localeCompare(b, 'fr'); });
  }
  // Choix de base, puis noms de la commune, puis « Autre… », puis « Inconnue »
  function optionsAvecNoms(base, noms) {
    var choix    = base.filter(function (o) { return o[0] !== 'Autre' && o[0] !== 'Inconnue'; });
    var inconnue = base.filter(function (o) { return o[0] === 'Inconnue'; });
    var cles = {};
    choix.forEach(function (o) { cles[cleNom(o[0])] = true; });
    var perso = noms.filter(function (n) { return !cles[cleNom(n)]; }).map(function (n) { return [n, n]; });
    return choix.concat(perso, [[VALEUR_AUTRE, 'Autre… (écrire le nom)']], inconnue);
  }
  // Texte écrit dans « Autre » → { valeur, nouveau }. S'il correspond à un
  // choix de la liste (aux accents et majuscules près), on garde ce choix.
  function resoudreNomAutre(options, texte) {
    var t = String(texte || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!t) return { valeur: '', nouveau: false };
    var k = cleNom(t);
    for (var i = 0; i < options.length; i++) {
      var o = options[i];
      if (!o[0] || o[0] === VALEUR_AUTRE) continue;
      if (cleNom(o[0]) === k || cleNom(o[1]) === k) return { valeur: o[0], nouveau: false };
    }
    return { valeur: t.charAt(0).toUpperCase() + t.slice(1), nouveau: true };
  }

  // ─── API publique ─────────────────────────────────────────────────────────
  return {
    arrondiM3: arrondiM3, formatNb: formatNb, jourLocalISO: jourLocalISO, calcVol: calcVol,
    volumeSortie: volumeSortie, volumePiece: volumePiece, clesGrumesSorties: clesGrumesSorties,
    campagneCloturee: campagneCloturee, campagnesOuvertes: campagnesOuvertes,
    grumesADebiter: grumesADebiter, grumesParUrgence: grumesParUrgence,
    validerRetoucheGrume: validerRetoucheGrume,
    DEVENIR_NON_SCIEE: DEVENIR_NON_SCIEE, bilanNonSciees: bilanNonSciees, texteNonSciees: texteNonSciees,
    texteDemande: texteDemande, texteProduit: texteProduit,
    debitsDuChoix: debitsDuChoix, recalculerDebitsAuto: recalculerDebitsAuto,
    produitsDepuisDemande: produitsDepuisDemande, produitValide: produitValide,
    normaliserProduitsPartages: normaliserProduitsPartages,
    OPTIONS_PROVENANCE: OPTIONS_PROVENANCE, OPTIONS_CAUSE: OPTIONS_CAUSE, VALEUR_AUTRE: VALEUR_AUTRE,
    nomsUniques: nomsUniques, optionsAvecNoms: optionsAvecNoms, resoudreNomAutre: resoudreNomAutre,
    getReservations:        getReservations,
    grumesReservees:        grumesReservees,
    getStockProduitsLibres: getStockProduitsLibres,
    volumeScieAttendu:      volumeScieAttendu,
    debitExternalise:      debitExternalise,
    ETATS_GRUME:           ETATS_GRUME,
    libelleEtatGrume:      libelleEtatGrume,
    grumeAPart:            grumeAPart,
    DIAMETRE_GROS_BOUT_MAX_DEFAUT: DIAMETRE_GROS_BOUT_MAX_DEFAUT,
    questionGrosBout:      questionGrosBout,
    cleNom:                cleNom,
    validerCorrectionGrume: validerCorrectionGrume,
    NUMERO_GRUME_CHIFFRES: NUMERO_GRUME_CHIFFRES,
    VALEUR_INCONNUE:       VALEUR_INCONNUE,
    formaterNumeroGrume:   formaterNumeroGrume,
    numeroDeNom:           numeroDeNom,
    estNumerotee:          estNumerotee,
    abattageInconnu:       abattageInconnu,
    urgenceDebitGrume:     urgenceDebitGrume,
    validerDebitGrume:     validerDebitGrume,
    EPAISSEUR_AUTRE_MIN:   EPAISSEUR_AUTRE_MIN,
    EPAISSEUR_AUTRE_MAX:   EPAISSEUR_AUTRE_MAX,
    epaisseurValide:       epaisseurValide,
    volumeDebitDemande:    volumeDebitDemande,
    diametreUtilisePlots:  diametreUtilisePlots,
    planchesPossibles:     planchesPossibles,
    ESSENCES_INFO:   ESSENCES_INFO,
    ESSENCES_ORDRE:  ESSENCES_ORDRE,
    prefixeCommune:  prefixeCommune,
    EPAISSEURS_PLOT:    EPAISSEURS_PLOT,
    mesuresGrume:       mesuresGrume,
    estimerDebit:       estimerDebit,
    volumeProduit:      volumeProduit,
    dateSecAir:         dateSecAir,
    getGrumesEnStock:   getGrumesEnStock,
    getStockProduits:   getStockProduits,
    validerSortieProduits: validerSortieProduits,
    getStock:        getStock,
    getHistorique:   getHistorique,
    entree:          entree,
    sortie:          sortie,
    validerEntree:   validerEntree,
    validerSortie:   validerSortie
  };

}());
