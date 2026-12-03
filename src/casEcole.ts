/**
 * Cas d'ecole publies, repris comme modeles chargeables et valides pas a pas
 * (tests/validation.test.ts, docs/validation/). Longueurs du modele en m,
 * efforts en kN, contraintes en MPa. Les donnees des sources en unites US sont
 * converties par les constantes nommees ci-dessous, sans arrondi.
 *
 * Sources :
 * - D. Darwin, C. W. Dolan, A. H. Nilson, Design of Concrete Structures,
 *   15e ed., McGraw-Hill, 2016, chapitre 17 : ex. 17.1 (p. 531-534) et
 *   ex. 17.3 (p. 538-540). Code ACI 318-14 : seule la statique (geometrie,
 *   efforts) et les sections A = F / (phi f_y) sont comparables a l'EC2.
 * - U. Obinna, Design of Deep Beams, Structville, 28 mars 2022 :
 *   exemple traite selon l'EN 1992-1-1.
 */
import type { ModelPreset } from './stm';

/** 1 kip = 4,4482216152605 kN (definition exacte de la livre-force). */
export const KN_PAR_KIP = 4.4482216152605;
/** 1 in = 0,0254 m (definition exacte). */
export const M_PAR_POUCE = 0.0254;
/** 1 ft = 12 in. */
export const M_PAR_PIED = 12 * M_PAR_POUCE;
/** 1 ksi = 1 kip / in2 = 6,894757 MPa. */
export const MPA_PAR_KSI = KN_PAR_KIP / (M_PAR_POUCE * M_PAR_POUCE) / 1000;
/** 1 in2 = 6,4516 cm2. */
export const CM2_PAR_POUCE2 = 6.4516;

/** f'_c = 5000 psi des exemples de Darwin et al. */
const FC_DARWIN = 5 * MPA_PAR_KSI;
/** f_y = 60 000 psi des exemples de Darwin et al. */
const FY_DARWIN = 60 * MPA_PAR_KSI;
/**
 * phi = 0,75 de l'ACI 318 pour les tirants : A = F / (phi f_y). Le reproduire
 * par gamma_s = 1 / phi rend la meme section requise que la source.
 */
const PHI_ACI = 0.75;

const po = (x: number) => x * M_PAR_POUCE;
const pi = (x: number) => x * M_PAR_PIED;
const kip = (f: number) => f * KN_PAR_KIP;

/**
 * Ex. 17.1 : bras de levier du treillis final. La source retient theta = 38,0 degres
 * (valeur conservatrice, p. 533) entre les bielles d'about et le tirant, sur une
 * demi-portee de 12 ft : z = 12 ft x tan 38,0 degres.
 */
export const Z_DARWIN_17_1 = pi(12) * Math.tan((38 * Math.PI) / 180);

/**
 * Ex. 17.3 : abscisse du noeud e (en pouces, depuis le noeud a). La figure 17.16c
 * le place a 8 + 12 = 20 in, mais avec 13 kips d'effort horizontal le noeud e n'y est
 * pas en equilibre (ecart de 1,8 kip, docs/validation/darwin-17-3-about.md). Le modele
 * garde la geometrie publiee et ne deplace que e, la ou l'equilibre est exact :
 * 67 [(x - 8)/8 - (28 - x)/12] = 67 x 8/12 + 13, soit x = 16 + 4,8 (2/3 + 13/67).
 */
export const XE_DARWIN_17_3 = 16 + 4.8 * (2 / 3 + 13 / 67);

/**
 * Ex. 17.2 : poutre de l'ex. 17.1 avec, en plus, une charge repartie representee par neuf
 * charges de 34,7 kips a 3 ft d'entraxe (3, 6, 9, 15, 18, 21, 27, 30 et 33 ft), figure 17.15b
 * et tableau 17.3. Les charges a 3, 6 et 9 ft descendent en eventail vers l'appui g ; celles
 * de 15 et 18 ft passent par les bielles eh et fi, puis remontent par les suspentes bh et ci.
 * La source donne a l'eventail une hauteur de 10,5 ft et a la bielle dg 9,5 ft ; ces deux
 * niveaux ne forment pas un treillis en equilibre (la membrure cd serait inclinee) : le modele
 * garde 9,5 ft pour toute la membrure haute (docs/validation/darwin-17-2-charges-reparties.md).
 */
export const Z_DARWIN_17_2 = pi(9.5);

function poutreCloisonDarwin172(): ModelPreset {
  const xd = 9.5 / Math.tan((38 * Math.PI) / 180); // ft, bielle dg a 38,0 degres (p. 536)
  const moitie: { id: string; x: number; y: number; charge?: number; plaque?: number }[] = [
    { id: 'g', x: 0, y: 0, plaque: 24 },
    { id: 'a', x: 3, y: 9.5, charge: 34.7, plaque: 36 },
    { id: 'b', x: 6, y: 9.5, charge: 34.7, plaque: 36 },
    { id: 'c', x: 9, y: 9.5, charge: 34.7, plaque: 36 },
    { id: 'd', x: xd, y: 9.5, charge: 1200, plaque: 24 },
    { id: 'e', x: 15, y: 9.5, charge: 34.7, plaque: 36 },
    { id: 'h', x: 6, y: 0 },
    { id: 'i', x: 9, y: 0 },
  ];
  const nodes: ModelPreset['nodes'] = [];
  for (const n of moitie) {
    for (const cote of ['', "'"]) {
      nodes.push({
        id: `N_${n.id}${cote}`,
        x: cote ? pi(36 - n.x) : pi(n.x),
        y: pi(n.y),
        fy: n.charge ? -kip(n.charge) : undefined,
        bearingWidth: n.plaque ? po(n.plaque) : undefined,
        isFixedInOpt: n.charge !== undefined || n.id === 'g',
      });
    }
  }
  nodes.push({ id: 'N_f', x: pi(18), y: pi(9.5), fy: -kip(34.7), bearingWidth: po(36), isFixedInOpt: true });
  const g = nodes.find((n) => n.id === 'N_g')!;
  Object.assign(g, { isSupport: true, supportType: 'pin' });
  Object.assign(nodes.find((n) => n.id === "N_g'")!, { isSupport: true, supportType: 'roller_x' });

  const tirant = { barDiameter: 36, barCount: 24, layers: 5, totalAreaCm2: 24 * 1.56 * CM2_PAR_POUCE2 };
  const barres: [string, string, 'strut' | 'tie'][] = [
    ['a', 'g', 'strut'], ['b', 'g', 'strut'], ['c', 'g', 'strut'], ['d', 'g', 'strut'],
    ['a', 'b', 'strut'], ['b', 'c', 'strut'], ['c', 'd', 'strut'], ['d', 'e', 'strut'], ['e', 'f', 'strut'],
    ['e', 'h', 'strut'], ['f', 'i', 'strut'], ['b', 'h', 'tie'], ['c', 'i', 'tie'], ['g', 'h', 'tie'], ['h', 'i', 'tie'],
  ];
  const members: ModelPreset['members'] = [];
  for (const [p, q, type] of barres) {
    for (const cote of ['', "'"]) {
      const de = p === 'f' ? 'N_f' : `N_${p}${cote}`;
      const a = q === 'f' ? 'N_f' : `N_${q}${cote}`;
      const m: ModelPreset['members'][number] = { id: `${type === 'strut' ? 'S' : 'T'}_${p}${q}${cote}`, fromNodeId: de, toNodeId: a, type };
      if (`${p}${q}` === 'dg') Object.assign(m, { hasTransverseTension: true, effectiveWidth: po(34.4) });
      if (type === 'tie' && (q === 'h' || q === 'i') && p !== 'b' && p !== 'c') Object.assign(m, { barDiameter: 36, rebarConfig: { ...tirant } });
      members.push(m);
    }
  }
  members.push({ id: 'T_ii', fromNodeId: 'N_i', toNodeId: "N_i'", type: 'tie', barDiameter: 36, rebarConfig: { ...tirant } });

  return {
    id: 'ecole_darwin_17_2',
    title: 'Cas d’école : poutre-cloison sous charges réparties (Darwin et al., ex. 17.2)',
    subtitle: 'Design of Concrete Structures, 15e éd., ex. 17.2 — éventail aux appuis et suspentes',
    dimension: '2D',
    description:
      'Poutre de l’ex. 17.1 avec, en plus, 8,28 kips/ft répartis (poids propre compris), représentés par neuf '
      + 'charges de 34,7 kips. Éventail de bielles vers chaque appui, suspentes bh et ci, membrure haute à 9,5 ft. '
      + 'Matériaux de la source : f′c = 5000 psi, f_y = 60 ksi, γs = 1/φ = 1,333 ; tirant de 24 No. 11.',
    concrete: {
      name: 'Poutre-cloison 36 ft × 12 ft, b = 24 in',
      thickness: po(24),
      points2D: [
        [po(-12), po(-15)],
        [pi(36) + po(12), po(-15)],
        [pi(36) + po(12), po(129)],
        [po(-12), po(129)],
      ],
    },
    concreteMat: { name: 'f′c = 5000 psi', fck: FC_DARWIN, gammaC: 1.5, alphaCc: 1.0, aggregateSize: 20 },
    steelMat: { name: 'Grade 60, γs = 1/φ', fyk: FY_DARWIN, gammaS: 1 / PHI_ACI, Es: 200 },
    nodes,
    members,
  };
}

export const CAS_ECOLE: ModelPreset[] = [
  {
    id: 'ecole_darwin_17_1',
    title: 'Cas d’école : poutre-cloison à deux charges (Darwin et al., ex. 17.1)',
    subtitle: 'Design of Concrete Structures, 15e éd., ex. 17.1 — treillis final θ = 38,0°',
    dimension: '2D',
    description:
      'Poutre de transfert de 36 ft (10,97 m) sur 12 ft (3,66 m), épaisseur 24 in, deux poteaux de 1200 kips '
      + 'aux tiers. Treillis final de la source (θ = 38,0°), largeurs de bielles et 22 No. 11 publiés. '
      + 'Matériaux de la source : f′c = 5000 psi, f_y = 60 ksi ; γs = 1/φ = 1,333 reproduit A = F/(φ f_y) de '
      + 'l’ACI 318. Les limites σ_Rd,max restent celles de l’EN 1992-1-1.',
    concrete: {
      name: 'Poutre-cloison 36 ft × 12 ft, b = 24 in',
      thickness: po(24),
      points2D: [
        [po(-12), po(-15)],
        [pi(36) + po(12), po(-15)],
        [pi(36) + po(12), po(129)],
        [po(-12), po(129)],
      ],
    },
    concreteMat: { name: 'f′c = 5000 psi', fck: FC_DARWIN, gammaC: 1.5, alphaCc: 1.0, aggregateSize: 20 },
    steelMat: { name: 'Grade 60, γs = 1/φ', fyk: FY_DARWIN, gammaS: 1 / PHI_ACI, Es: 200 },
    nodes: [
      { id: 'N_b', x: 0, y: 0, isSupport: true, supportType: 'pin', bearingWidth: po(24), isFixedInOpt: true },
      { id: 'N_d', x: pi(36), y: 0, isSupport: true, supportType: 'roller_x', bearingWidth: po(24), isFixedInOpt: true },
      { id: 'N_a', x: pi(12), y: Z_DARWIN_17_1, fy: -kip(1200), bearingWidth: po(24), isFixedInOpt: true },
      { id: 'N_c', x: pi(24), y: Z_DARWIN_17_1, fy: -kip(1200), bearingWidth: po(24), isFixedInOpt: true },
    ],
    members: [
      { id: 'S_ab', fromNodeId: 'N_b', toNodeId: 'N_a', type: 'strut', hasTransverseTension: true, effectiveWidth: po(39.0) },
      { id: 'S_ac', fromNodeId: 'N_a', toNodeId: 'N_c', type: 'strut', effectiveWidth: po(30.7) },
      { id: 'S_cd', fromNodeId: 'N_c', toNodeId: 'N_d', type: 'strut', hasTransverseTension: true, effectiveWidth: po(39.0) },
      {
        id: 'T_bd', fromNodeId: 'N_b', toNodeId: 'N_d', type: 'tie', barDiameter: 36,
        rebarConfig: { barDiameter: 36, barCount: 22, layers: 5, totalAreaCm2: 34.3 * CM2_PAR_POUCE2 },
      },
    ],
  },
  poutreCloisonDarwin172(),
  {
    id: 'ecole_darwin_17_3',
    title: 'Cas d’école : about entaillé (Darwin et al., ex. 17.3)',
    subtitle: 'Design of Concrete Structures, 15e éd., ex. 17.3 — modèle 2 de la figure 17.16',
    dimension: '2D',
    description:
      'About entaillé d’une poutre en T préfabriquée : âme de 10 in, hauteur 24 in, entaille de 10 in sur 8 in. '
      + 'Réaction de 67 kips et effort horizontal de 13 kips appliqués au nœud a (plaque 4 × 10 in). '
      + 'Coupure à droite du treillis : appui fixe en g, appui glissant verticalement en f. Le nœud e est '
      + 'déplacé de 3 mm pour que l’équilibre publié (non bouclé à 1,8 kip près) soit exact. '
      + 'Matériaux de la source : f′c = 5000 psi, f_y = 60 ksi, γs = 1/φ = 1,333.',
    concrete: {
      name: 'About entaillé, âme 10 in',
      thickness: po(10),
      points2D: [
        [po(-2), po(8)],
        [po(6), po(8)],
        [po(6), po(-2)],
        [po(40), po(-2)],
        [po(40), po(22)],
        [po(-2), po(22)],
      ],
    },
    concreteMat: { name: 'f′c = 5000 psi', fck: FC_DARWIN, gammaC: 1.5, alphaCc: 1.0, aggregateSize: 20 },
    steelMat: { name: 'Grade 60, γs = 1/φ', fyk: FY_DARWIN, gammaS: 1 / PHI_ACI, Es: 200 },
    nodes: [
      { id: 'N_a', x: 0, y: po(8), fx: -kip(13), fy: kip(67), bearingWidth: po(4), bearingDepth: po(10), isFixedInOpt: true },
      { id: 'N_b', x: po(8), y: po(20) },
      { id: 'N_d', x: po(8), y: 0 },
      { id: 'N_e', x: po(XE_DARWIN_17_3), y: po(8) },
      { id: 'N_f', x: po(28), y: po(20), isSupport: true, supportType: 'roller_y', isFixedInOpt: true },
      { id: 'N_g', x: po(28), y: 0, isSupport: true, supportType: 'pin', isFixedInOpt: true },
    ],
    members: [
      { id: 'S_ab', fromNodeId: 'N_a', toNodeId: 'N_b', type: 'strut', hasTransverseTension: true, effectiveWidth: po(4.79) },
      { id: 'S_bf', fromNodeId: 'N_b', toNodeId: 'N_f', type: 'strut', effectiveWidth: po(2.66) },
      { id: 'S_de', fromNodeId: 'N_d', toNodeId: 'N_e', type: 'strut', hasTransverseTension: true, effectiveWidth: po(7.19) },
      { id: 'S_ef', fromNodeId: 'N_e', toNodeId: 'N_f', type: 'strut', hasTransverseTension: true, effectiveWidth: po(4.79) },
      {
        id: 'T_ae', fromNodeId: 'N_a', toNodeId: 'N_e', type: 'tie', barDiameter: 25,
        rebarConfig: { barDiameter: 25, barCount: 2, layers: 1, totalAreaCm2: 1.58 * CM2_PAR_POUCE2 },
      },
      {
        id: 'T_bd', fromNodeId: 'N_b', toNodeId: 'N_d', type: 'tie', barDiameter: 16,
        rebarConfig: { barDiameter: 16, barCount: 6, layers: 1, totalAreaCm2: 1.86 * CM2_PAR_POUCE2 },
      },
      {
        id: 'T_dg', fromNodeId: 'N_d', toNodeId: 'N_g', type: 'tie', barDiameter: 25,
        rebarConfig: { barDiameter: 25, barCount: 3, layers: 1, totalAreaCm2: 2.37 * CM2_PAR_POUCE2 },
      },
      {
        id: 'T_fg', fromNodeId: 'N_f', toNodeId: 'N_g', type: 'tie', barDiameter: 16,
        rebarConfig: { barDiameter: 16, barCount: 6, layers: 1, totalAreaCm2: 1.86 * CM2_PAR_POUCE2 },
      },
    ],
  },
  {
    id: 'ecole_structville_poutre_cloison',
    title: 'Cas d’école : poutre-cloison EC2 (Structville, 2022)',
    subtitle: 'Design of Deep Beams, exemple traité selon l’EN 1992-1-1 — z = 2000 mm, θ = 53,13°',
    dimension: '2D',
    description:
      'Voile-poutre de 6450 × 3000 mm, épaisseur 225 mm, sur poteaux de 450 mm (portée entre axes 6,0 m). '
      + 'Charges de 795 kN aux quarts de portée, bras de levier 2000 mm. C25/30 avec αcc = 0,85, B500, '
      + 'γs = 1,15. Largeur de bielle au nœud 3 : 532,8 mm telle que publiée.',
    concrete: {
      name: 'Voile-poutre 6450 × 3000 mm, b = 225 mm',
      thickness: 0.225,
      points2D: [
        [-0.225, -0.18],
        [6.225, -0.18],
        [6.225, 2.82],
        [-0.225, 2.82],
      ],
    },
    concreteMat: { name: 'C25/30', fck: 25, gammaC: 1.5, alphaCc: 0.85, aggregateSize: 20 },
    steelMat: { name: 'B500', fyk: 500, gammaS: 1.15, Es: 200 },
    nodes: [
      { id: 'N3', x: 0, y: 0, isSupport: true, supportType: 'pin', bearingWidth: 0.45, isFixedInOpt: true },
      { id: 'N5', x: 6.0, y: 0, isSupport: true, supportType: 'roller_x', bearingWidth: 0.45, isFixedInOpt: true },
      // Charge repartie sur toute la longueur (6450 mm) : chaque noeud en recoit la moitie, 3225 mm.
      { id: 'N2', x: 1.5, y: 2.0, fy: -795, isFixedInOpt: true, bearingWidth: 3.225 },
      { id: 'N4', x: 4.5, y: 2.0, fy: -795, isFixedInOpt: true, bearingWidth: 3.225 },
    ],
    members: [
      { id: 'C23', fromNodeId: 'N3', toNodeId: 'N2', type: 'strut', effectiveWidth: 0.532799 },
      { id: 'C24', fromNodeId: 'N2', toNodeId: 'N4', type: 'strut' },
      { id: 'C45', fromNodeId: 'N4', toNodeId: 'N5', type: 'strut', effectiveWidth: 0.532799 },
      {
        id: 'T35', fromNodeId: 'N3', toNodeId: 'N5', type: 'tie', barDiameter: 16,
        rebarConfig: { barDiameter: 16, barCount: 8, layers: 2, totalAreaCm2: 16.08 },
      },
    ],
  },
];
