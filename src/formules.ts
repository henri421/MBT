/**
 * Description du calcul pour le classeur Excel commun (fiche 11.3, mode
 * Valeurs) : les saisies, les resultats du solveur en valeurs figees (efforts,
 * largeurs, sections, contraintes des noeuds, reactions), et les formules
 * fermees en aval (resistances, capacites, contraintes, verifications). Un
 * tirant dont l'effort resolu est compressif y a une resistance nulle. La
 * mise en page est celle d'aedificium-ui (`classeurDeCalcul`) ; ce module ne
 * fournit que des donnees.
 *
 * Le solveur de treillis, les largeurs de bielle et les sections d'armatures
 * proposees ne se refont pas en formules : ils sont figes, et le classeur
 * verrouille ses donnees.
 *
 * Les longueurs d'ancrage des tirants (§8.4) sont en formules, avec les memes
 * expressions que le moteur d'ancrage commun (dispositions-constructives) ;
 * leurs valeurs en cache viennent du noyau.
 *
 * Aucun import de l'interface. Unites : kN, m, mm, cm2, MPa.
 */

import type { CartoucheXlsx, ClasseurCalcul, GroupeXlsx, LigneCalculXlsx, LigneDonneeXlsx, VerificationXlsx } from 'aedificium-ui';
import { fctmDepuisFck, longueurMinimale } from 'dispositions-constructives';
import type { ConcreteMaterial, DimensionMode, SolverResult, STMMember, STMNode, SteelMaterial } from './stm';
import { calculateAnchorageLengths } from './rebarCalculator';

/** Le modele tel que le classeur le lit (`ModeleMbt` de l'app y convient). */
export interface ModeleClasseur {
  dimension: DimensionMode;
  beton: { thickness: number };
  materiauBeton: ConcreteMaterial;
  acier: SteelMaterial;
  noeuds: readonly STMNode[];
  barres: readonly STMMember[];
}

/** Plus petit nombre de decimales (0 a 4) qui ecrit la valeur sans la deformer. */
function decimalesDe(v: number): number {
  for (let d = 0; d < 4; d++) if (Math.abs(Number(v.toFixed(d)) - v) < 1e-9) return d;
  return 4;
}

const donnee = (grandeur: string, symbole: string, nom: string, valeur: number, unite: string, source?: string, decimales?: number): LigneDonneeXlsx => ({
  grandeur, symbole, nom, valeur, unite, decimales: decimales ?? decimalesDe(valeur), source,
});
const formule = (grandeur: string, symbole: string, nom: string, f: string, valeur: number, unite: string, clause?: string, decimales?: number): LigneCalculXlsx => ({
  grandeur, symbole, nom, formule: f, valeur, unite, clause, decimales,
});
const figee = (grandeur: string, symbole: string, nom: string, valeur: number, unite: string, clause?: string, decimales?: number): LigneCalculXlsx => ({
  grandeur, symbole, nom, valeur, unite, clause, decimales,
});

const C_BIELLES = '§6.5.2';
const C_TIRANTS = '§6.5.3';
const C_NOEUDS = '§6.5.4';
const C_PRESSIONS = '§6.7';

/** Facteur k du §6.5.4 par type de noeud (1 pour un type non classe, comme le noyau). */
function facteurNoeud(type: string): number {
  return type === 'CCT' ? 0.85 : type === 'CTT' ? 0.75 : 1.0;
}

/**
 * Le classeur du calcul. Un treillis instable ne donne que les donnees.
 */
export function classeurMbt(m: ModeleClasseur, r: SolverResult, cartouche: CartoucheXlsx): ClasseurCalcul {
  const en3d = m.dimension === '3D';
  const beton = m.materiauBeton;
  const acier = m.acier;
  const bw = m.beton.thickness;

  // Noms : l'identifiant d'un noeud ou d'une barre est libre, son suffixe est
  // rendu valide et unique dans sa categorie.
  const suffixes = (ids: readonly string[]): Map<string, string> => {
    const pris = new Set<string>();
    const sortie = new Map<string, string>();
    for (const id of ids) {
      const base = id.replace(/[^A-Za-z0-9_]/g, '_');
      let n = base;
      for (let i = 2; pris.has(n); i++) n = `${base}_${i}`;
      pris.add(n);
      sortie.set(id, n);
    }
    return sortie;
  };
  const idsNoeuds = suffixes(m.noeuds.map((n) => n.id));
  const idsBarres = suffixes(m.barres.map((b) => b.id));
  const sn = (id: string): string => idsNoeuds.get(id) as string;
  const sb = (id: string): string => idsBarres.get(id) as string;

  // --- Donnees ---------------------------------------------------------------
  const geometrie: LigneDonneeXlsx[] = [donnee('Épaisseur', 'b_w', 'b_w', bw, 'm')];
  for (const n of m.noeuds) {
    geometrie.push(donnee(`Abscisse du nœud ${n.id}`, 'x', `x_${sn(n.id)}`, n.x, 'm'));
    geometrie.push(donnee(`Ordonnée du nœud ${n.id}`, 'y', `y_${sn(n.id)}`, n.y, 'm'));
    if (en3d) geometrie.push(donnee(`Cote du nœud ${n.id}`, 'z', `z_${sn(n.id)}`, n.z ?? 0, 'm'));
  }
  // Une epaisseur propre a une barre est une saisie de plus.
  const epaisseurs = new Map<string, string>();
  for (const b of m.barres) {
    if (b.thickness && b.thickness !== bw) {
      const nm = `b_w_${sb(b.id)}`;
      epaisseurs.set(b.id, nm);
      geometrie.push(donnee(`Épaisseur de la barre ${b.id}`, 'b_w', nm, b.thickness, 'm'));
    }
  }

  const materiaux: LigneDonneeXlsx[] = [
    donnee('Résistance caractéristique du béton', 'f_ck', 'f_ck', beton.fck, 'MPa'),
    donnee('Coefficient partiel du béton', 'γ_c', 'gamma_C', beton.gammaC, '-', undefined, Math.max(2, decimalesDe(beton.gammaC))),
    donnee('Coefficient de charge de longue durée', 'α_cc', 'alpha_cc', beton.alphaCc, '-', undefined, Math.max(2, decimalesDe(beton.alphaCc))),
    donnee('Limite d’élasticité de l’acier', 'f_yk', 'f_yk', acier.fyk, 'MPa'),
    donnee('Coefficient partiel de l’acier', 'γ_s', 'gamma_S', acier.gammaS, '-', undefined, Math.max(2, decimalesDe(acier.gammaS))),
  ];

  const charges: LigneDonneeXlsx[] = [];
  for (const n of m.noeuds) {
    if ((n.fx ?? 0) === 0 && (n.fy ?? 0) === 0 && (n.fz ?? 0) === 0) continue;
    const axes: Array<['x' | 'y' | 'z', number]> = [['x', n.fx ?? 0], ['y', n.fy ?? 0], ...(en3d ? [['z', n.fz ?? 0] as ['z', number]] : [])];
    for (const [axe, f] of axes) charges.push(donnee(`Force appliquée au nœud ${n.id}, selon ${axe}`, `F_${axe}`, `F_${axe}_${sn(n.id)}`, f, 'kN'));
  }

  const donnees: GroupeXlsx<LigneDonneeXlsx>[] = [
    { titre: 'Géométrie', lignes: geometrie },
    { titre: 'Matériaux', lignes: materiaux },
    ...(charges.length > 0 ? [{ titre: 'Cas de charges', lignes: charges }] : []),
  ];

  if (!r.success || !r.isStable) return { cartouche, donnees, calcul: [], verifications: [] };

  // --- Calcul ----------------------------------------------------------------
  const fcd = (beton.alphaCc * beton.fck) / beton.gammaC;
  const nuP = 1 - beton.fck / 250;
  const fyd = acier.fyk / acier.gammaS;
  const calcul: GroupeXlsx<LigneCalculXlsx>[] = [
    {
      titre: 'Résistances de calcul',
      lignes: [
        formule('Résistance de calcul du béton', 'f_cd', 'f_cd', 'alpha_cc*f_ck/gamma_C', fcd, 'MPa', '3.1.6'),
        formule('Coefficient de réduction', 'ν\'', 'nu_p', '1-f_ck/250', nuP, '-', '(6.57N)'),
        formule('Limite d’élasticité de calcul', 'f_yd', 'f_yd', 'f_yk/gamma_S', fyd, 'MPa', '3.2.7'),
      ],
    },
  ];

  // Adherence (§8.4.2) : f_ctk,0.05 plafonne au C60/75, comme le moteur d'ancrage commun.
  // Les valeurs en cache viennent du noyau (`calculateAnchorageLengths`) ; l_b,rqd et
  // l_b,min, que le noyau n'expose pas sans arrondi, sont refaits avec les memes
  // fonctions du moteur.
  const aDesTirants = m.barres.some((b) => r.memberResults.get(b.id)?.requiredAs !== undefined);
  const fckAdh = Math.min(beton.fck, 60);
  const fctm = fctmDepuisFck(fckAdh);
  const fctd = (0.7 * fctm) / beton.gammaC;
  const adherence: GroupeXlsx<LigneCalculXlsx>[] = aDesTirants
    ? [
        {
          titre: 'Adhérence des armatures',
          lignes: [
            formule('Résistance retenue pour l’adhérence', 'f_ck,adh', 'fck_adh', 'MIN(f_ck,60)', fckAdh, 'MPa', '8.4.2(2)'),
            formule('Résistance moyenne en traction', 'f_ctm', 'f_ctm', 'IF(fck_adh<=50,0.3*POWER(fck_adh,2/3),2.12*LN(1+(fck_adh+8)/10))', fctm, 'MPa', 'tableau 3.1'),
            formule('Résistance de calcul en traction', 'f_ctd', 'f_ctd', '0.7*f_ctm/gamma_C', fctd, 'MPa', '8.4.2(2)'),
          ],
        },
      ]
    : [];

  const bielles: GroupeXlsx<LigneCalculXlsx>[] = [];
  const tirants: GroupeXlsx<LigneCalculXlsx>[] = [];
  const verifBarres = new Map<string, VerificationXlsx>();
  for (const b of m.barres) {
    const res = r.memberResults.get(b.id);
    if (!res) continue;
    const s = sb(b.id);
    const effort = Math.abs(res.force);
    if (res.requiredAs !== undefined) {
      // Tirant : As,req = F / fyd, capacite = As,prov fyd.
      const F = `F_Ed_${s}`;
      const A = `A_s_${s}`;
      const Rd = `F_Rd_${s}`;
      const provisoire = res.providedAs as number;
      let ancrage: LigneCalculXlsx[] = [];
      if (res.anchorageLengthMm !== undefined) {
        // Meme diametre que le noyau (`checkEurocodeMember`), conditions d'adherence bonnes.
        const phi = b.rebarConfig?.barDiameter ?? b.barDiameter ?? 16;
        const noyau = calculateAnchorageLengths(phi, beton.fck, acier.fyk, acier.gammaS, beton.gammaC);
        const eta2 = phi <= 32 ? 1 : (132 - phi) / 100;
        const lbRqd = (phi / 4) * (fyd / noyau.fbd);
        const lbMin = longueurMinimale(lbRqd, phi, 'traction').valeur;
        ancrage = [
          figee('Diamètre des barres', 'φ', `phi_${s}`, phi, 'mm', C_TIRANTS, 0),
          formule('Coefficient de diamètre', 'η_2', `eta2_${s}`, `IF(phi_${s}<=32,1,(132-phi_${s})/100)`, eta2, '-', '8.4.2(2)'),
          formule('Contrainte d’adhérence', 'f_bd', `f_bd_${s}`, `2.25*1*eta2_${s}*f_ctd`, noyau.fbd, 'MPa', '(8.2)'),
          formule('Longueur d’ancrage de référence', 'l_b,rqd', `l_brqd_${s}`, `phi_${s}/4*f_yd/f_bd_${s}`, lbRqd, 'mm', '(8.3)', 0),
          formule('Longueur d’ancrage minimale', 'l_b,min', `l_bmin_${s}`, `MAX(0.3*l_brqd_${s},10*phi_${s},100)`, lbMin, 'mm', '(8.6)', 0),
          formule('Longueur d’ancrage droite', 'l_bd', `l_bd_${s}`, `ROUNDDOWN(MAX(l_brqd_${s},l_bmin_${s})+0.5,0)`, res.anchorageLengthMm, 'mm', '8.4.4', 0),
        ];
      }
      tirants.push({
        titre: `Tirant ${b.id}`,
        lignes: [
          figee('Effort de calcul', 'F_Ed', F, effort, 'kN', C_TIRANTS),
          formule('Section d’armatures nécessaire', 'A_s,req', `A_sreq_${s}`, `${F}/(f_yd/10)`, res.requiredAs, 'cm²', C_TIRANTS),
          figee('Section d’armatures retenue', 'A_s', A, provisoire, 'cm²', C_TIRANTS),
          ...ancrage,
          formule('Résistance du tirant', 'F_Rd', Rd, `${A}*f_yd/10`, res.designCapacity, 'kN', C_TIRANTS),
        ],
      });
      verifBarres.set(b.id, { nom: `Tirant ${b.id}`, sollicitation: F, resistance: Rd, unite: 'kN', valeurSollicitation: effort, valeurResistance: res.designCapacity, clause: C_TIRANTS });
    } else if (b.type === 'tie') {
      // Tirant comprime : incoherence de modele, resistance nulle (taux infini, non conforme).
      const F = `F_Ed_${s}`;
      const Rd = `F_Rd_${s}`;
      tirants.push({
        titre: `Tirant ${b.id}`,
        lignes: [figee('Effort de calcul', 'F_Ed', F, effort, 'kN', C_TIRANTS), figee('Résistance du tirant', 'F_Rd', Rd, res.designCapacity, 'kN', C_TIRANTS)],
      });
      verifBarres.set(b.id, { nom: `Tirant ${b.id}`, sollicitation: F, resistance: Rd, unite: 'kN', valeurSollicitation: effort, valeurResistance: res.designCapacity, clause: C_TIRANTS });
    } else {
      const F = `F_Ed_${s}`;
      const sig = `sig_Rd_${s}`;
      const w = `w_${s}`;
      const Rd = `F_Rd_${s}`;
      const epaisseur = epaisseurs.get(b.id) ?? 'b_w';
      bielles.push({
        titre: `Bielle ${b.id}`,
        lignes: [
          figee('Effort de calcul', 'F_Ed', F, effort, 'kN', C_BIELLES),
          formule('Contrainte limite de la bielle', 'σ_Rd,max', sig, b.hasTransverseTension ? '0.6*nu_p*f_cd' : 'f_cd', res.designStressLimit, 'MPa', C_BIELLES),
          formule('Largeur nécessaire', 'w_req', `w_req_${s}`, `${F}/(${epaisseur}*${sig})`, res.effectiveWidthRequired, 'mm', C_BIELLES, 1),
          figee('Largeur retenue', 'w', w, res.effectiveWidthActual as number, 'mm', C_BIELLES, 1),
          formule('Résistance de la bielle', 'F_Rd', Rd, `${epaisseur}*${w}*${sig}`, res.designCapacity, 'kN', C_BIELLES),
        ],
      });
      verifBarres.set(b.id, { nom: `Bielle ${b.id}`, sollicitation: F, resistance: Rd, unite: 'kN', valeurSollicitation: effort, valeurResistance: res.designCapacity, clause: C_BIELLES });
    }
  }

  const noeuds: GroupeXlsx<LigneCalculXlsx>[] = [];
  const verifNoeuds: VerificationXlsx[] = [];
  const verifPressions: VerificationXlsx[] = [];
  for (const n of m.noeuds) {
    const res = r.nodeResults.get(n.id);
    if (!res || res.actualBearingArea <= 0) continue;
    const s = sn(n.id);
    const F = `F_N_${s}`;
    const A = `A_N_${s}`;
    const sig = `sigma_N_${s}`;
    const lim = `sigma_Rd_N_${s}`;
    const k = facteurNoeud(res.nodeType);
    // Face determinante (EC2 6.5.4) : la plaque, ou la face d'une bielle de largeur donnee.
    const effortNoeud = res.effortFace ?? (res.bearingStress * res.actualBearingArea) / 10;
    const aireNoeud = res.aireFace ?? res.actualBearingArea;
    const lignes: LigneCalculXlsx[] = [
      figee('Effort au nœud', 'F', F, effortNoeud, 'kN', C_NOEUDS),
      figee(res.bielleFace ? `Aire de la face de la bielle ${res.bielleFace}` : 'Aire d’appui', 'A', A, aireNoeud, 'cm²', C_NOEUDS, 0),
      formule('Contrainte d’appui', 'σ', sig, `10*${F}/${A}`, res.bearingStress, 'MPa', C_NOEUDS),
      formule('Contrainte limite du nœud', 'σ_Rd,max', lim, k === 1 ? 'nu_p*f_cd' : `${k}*nu_p*f_cd`, res.designStressLimit, 'MPa', C_NOEUDS),
    ];
    if (res.localBearingLimit !== undefined) {
      const limLocale = `sigma_Rdu_N_${s}`;
      lignes.push(figee('Contrainte limite d’écrasement local', 'σ_Rdu', limLocale, res.localBearingLimit, 'MPa', C_PRESSIONS));
      verifPressions.push({ nom: `Pression localisée ${n.id}`, sollicitation: sig, resistance: limLocale, unite: 'MPa', valeurSollicitation: res.bearingStress, valeurResistance: res.localBearingLimit, clause: C_PRESSIONS });
    }
    noeuds.push({ titre: `Nœud ${n.id}`, lignes });
    verifNoeuds.push({ nom: `Nœud ${n.id}`, sollicitation: sig, resistance: lim, unite: 'MPa', valeurSollicitation: res.bearingStress, valeurResistance: res.designStressLimit, clause: C_NOEUDS });
  }

  const reactions: LigneCalculXlsx[] = [];
  for (const n of m.noeuds) {
    if (!n.isSupport) continue;
    const res = r.nodeResults.get(n.id);
    if (!res) continue;
    const axes: Array<['x' | 'y' | 'z', number]> = [['x', res.rx], ['y', res.ry], ...(en3d ? [['z', res.rz] as ['z', number]] : [])];
    for (const [axe, f] of axes) reactions.push(figee(`Réaction d’appui au nœud ${n.id}, selon ${axe}`, `R_${axe}`, `R_${axe}_${sn(n.id)}`, f, 'kN'));
  }

  const verifications: VerificationXlsx[] = [];
  for (const b of m.barres) {
    const v = verifBarres.get(b.id);
    if (v) verifications.push(v);
  }
  verifications.push(...verifNoeuds, ...verifPressions);

  const classeur: ClasseurCalcul = {
    cartouche,
    donnees,
    calcul: [...calcul, ...bielles, ...adherence, ...tirants, ...noeuds, ...(reactions.length > 0 ? [{ titre: 'Réactions d’appui', lignes: reactions }] : [])],
    verifications,
  };
  // Garde : deux elements aux identifiants voisins ne doivent pas partager un nom.
  const vus = new Set<string>();
  for (const g of [...classeur.donnees, ...classeur.calcul]) {
    for (const l of g.lignes) {
      const nm = l.nom;
      if (nm === undefined) continue;
      if (vus.has(nm)) throw new Error(`Classeur : nom en double ${nm} (identifiants de barres ou de nœuds trop proches).`);
      vus.add(nm);
    }
  }
  return classeur;
}
