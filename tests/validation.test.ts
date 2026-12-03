// Etape 14 §6, piste 2 : cas d'ecole publies, valides pas a pas. Chaque valeur attendue cite sa
// source (titre, page) ; les pages docs/validation/<cas>.md donnent donnees, valeurs publiees,
// valeurs de l'app et ecarts. Les modeles testes sont ceux que l'app charge (PRESETS).
//
// Tolerance : une valeur publiee arrondie au dernier chiffre affiche est comparee a ± 1/2 unite
// de ce chiffre (plus l'arrondi des conversions US -> SI, negligeable). Les ecarts plus larges
// sont justifies au cas par cas. A ne pas modifier.
import { describe, expect, it } from 'vitest';

import { PRESETS } from '../src/templates';
import { solveTruss } from '../src/matrixSolver';
import type { ModelPreset, SolverResult, STMNode } from '../src/stm';
import { CM2_PAR_POUCE2, KN_PAR_KIP, MPA_PAR_KSI, M_PAR_PIED, M_PAR_POUCE } from '../src/casEcole';

function cas(id: string): ModelPreset {
  const p = PRESETS.find((x) => x.id === id);
  if (p === undefined) throw new Error(`modele absent : ${id}`);
  return p;
}

function resoudre(p: ModelPreset, noeuds: STMNode[] = p.nodes): SolverResult {
  return solveTruss(noeuds, p.members, p.concreteMat, p.steelMat, p.concrete.thickness, p.dimension);
}

function barre(r: SolverResult, id: string) {
  const m = r.memberResults.get(id);
  if (m === undefined) throw new Error(`barre absente : ${id}`);
  return m;
}

function noeud(r: SolverResult, id: string) {
  const n = r.nodeResults.get(id);
  if (n === undefined) throw new Error(`noeud absent : ${id}`);
  return n;
}

/** |app - publie| <= demiUnite : valeur publiee arrondie a 2 x demiUnite. */
function proche(app: number, publie: number, demiUnite: number): void {
  expect(Math.abs(app - publie), `app ${app} / publie ${publie}`).toBeLessThanOrEqual(demiUnite * (1 + 1e-9));
}

const kips = (fKn: number) => fKn / KN_PAR_KIP;
const ksi = (sMpa: number) => sMpa / MPA_PAR_KSI;
const pouces2 = (aCm2: number) => aCm2 / CM2_PAR_POUCE2;

/** EN 1992-1-1:2004, 6.5.4 (6.60) a (6.62), k recommandes : sigma_Rd,max = k nu' f_cd. */
function limiteNoeudEc2(k: number, fck: number, alphaCc: number, gammaC: number): number {
  return k * (1 - fck / 250) * (alphaCc * fck) / gammaC;
}

describe('Darwin, Dolan, Nilson, Design of Concrete Structures, 15e ed., ex. 17.1 : poutre-cloison', () => {
  const p = cas('ecole_darwin_17_1');
  const r = resoudre(p);

  it('donnees de la source : portee 36 ft, charges 1200 kips aux tiers, b = 24 in (p. 531)', () => {
    expect(p.concrete.thickness).toBeCloseTo(24 * M_PAR_POUCE, 12);
    const a = p.nodes.find((n) => n.id === 'N_a')!;
    const d = p.nodes.find((n) => n.id === 'N_d')!;
    expect(kips(-a.fy!)).toBeCloseTo(1200, 9);
    expect(a.x / M_PAR_PIED).toBeCloseTo(12, 9);
    expect(d.x / M_PAR_PIED).toBeCloseTo(36, 9);
    expect(r.success, r.message).toBe(true);
  });

  it('treillis final, theta = 38,0 degres : bielle ab 1949 kips, bielle ac et tirant 1536 kips (p. 533)', () => {
    proche(kips(-barre(r, 'S_ab').force), 1949, 0.5);
    proche(kips(-barre(r, 'S_cd').force), 1949, 0.5);
    proche(kips(-barre(r, 'S_ac').force), 1536, 0.5);
    proche(kips(barre(r, 'T_bd').force), 1536, 0.5);
    proche(kips(noeud(r, 'N_b').ry), 1200, 0.5);
    proche(kips(noeud(r, 'N_d').ry), 1200, 0.5);
  });

  it('treillis d essai a 0,8 h = 9,6 ft : bielle 1921 kips, tirant et bielle horizontale 1500 kips (p. 532)', () => {
    const essai = p.nodes.map((n) => (n.id === 'N_a' || n.id === 'N_c' ? { ...n, y: 9.6 * M_PAR_PIED } : n));
    const re = resoudre(p, essai);
    proche(kips(-barre(re, 'S_ab').force), 1921, 0.5);
    proche(kips(-barre(re, 'S_ac').force), 1500, 0.5);
    proche(kips(barre(re, 'T_bd').force), 1500, 0.5);
  });

  it('tirant : A_ts = F / (phi f_y) = 34,1 in2 (p. 533), avec gamma_s = 1/phi', () => {
    proche(pouces2(barre(r, 'T_bd').requiredAs!), 34.1, 0.05);
    // 22 No. 11 : 34,3 in2 publies, repris tels quels
    proche(pouces2(barre(r, 'T_bd').providedAs!), 34.3, 0.005);
  });

  it('pression sous les poteaux : p = 1200 / (24 x 24) = 2,08 ksi aux noeuds a et b (p. 533)', () => {
    // Avant correction, l'app rapportait la bielle de 1949 kips a la plaque : 3,38 ksi.
    proche(ksi(noeud(r, 'N_a').bearingStress), 2.08, 0.005);
    proche(ksi(noeud(r, 'N_b').bearingStress), 2.08, 0.005);
    // Bielles de largeur publiee (39,0 et 30,7 in) : meme pression, noeud hydrostatique.
    proche(ksi(barre(r, 'S_ab').stress), 2.08, 0.005);
    proche(ksi(barre(r, 'S_ac').stress), 2.08, 0.005);
  });

  it('limites EN 1992-1-1 (non publiees par la source, ACI) : CCC en a, CCT en b', () => {
    const { fck, alphaCc, gammaC } = p.concreteMat;
    expect(noeud(r, 'N_a').nodeType).toBe('CCC');
    expect(noeud(r, 'N_b').nodeType).toBe('CCT');
    expect(noeud(r, 'N_a').designStressLimit).toBeCloseTo(limiteNoeudEc2(1.0, fck, alphaCc, gammaC), 9);
    expect(noeud(r, 'N_b').designStressLimit).toBeCloseTo(limiteNoeudEc2(0.85, fck, alphaCc, gammaC), 9);
  });
});

describe('Darwin, Dolan, Nilson, Design of Concrete Structures, 15e ed., ex. 17.2 : charges reparties', () => {
  const p = cas('ecole_darwin_17_2');
  const r = resoudre(p);
  const ecart = (app: number, publie: number) => Math.abs(app - publie) / publie;

  it('donnees de la source : neuf charges de 34,7 kips et deux de 1200 kips (p. 534-536)', () => {
    expect(r.success, r.message).toBe(true);
    const charges = p.nodes.filter((n) => (n.fy ?? 0) < 0).map((n) => kips(-n.fy!));
    expect(charges.filter((f) => Math.abs(f - 34.7) < 1e-9)).toHaveLength(9);
    expect(charges.filter((f) => Math.abs(f - 1200) < 1e-9)).toHaveLength(2);
    // Reaction : 1200 + 312 / 2 = 1356 kips (p. 536, arrondie ensuite a 1360 dans le texte)
    proche(kips(noeud(r, 'N_g').ry), 1356, 0.5);
    for (const n of r.nodeResults.values()) expect(n.equilibriumResidual, n.nodeId).toBeLessThan(1e-6);
  });

  it('tableau 17.3 (p. 537) : dg 1949 kips ; eh 47,8 et fi 24,0 kips ; suspentes 34,7 et 17,4 kips', () => {
    proche(kips(-barre(r, 'S_dg').force), 1949, 0.5);
    expect(ecart(kips(-barre(r, 'S_eh').force), 47.8)).toBeLessThan(0.005);
    // fi : la source arrondit sa demi-charge 17,35 a 17,4 kips, d'ou 0,3 %.
    expect(ecart(kips(-barre(r, 'S_fi').force), 24.0)).toBeLessThan(0.005);
    proche(kips(barre(r, 'T_bh').force), 34.7, 0.05);
    proche(kips(barre(r, 'T_ci').force), 17.4, 0.05);
  });

  it('eventail ag, bg, cg : a 5 % du tableau 17.3 (36,1 ; 79,9 ; 68,6 kips), ecart venant de la source', () => {
    // Justification : la source prend 10,5 ft de haut pour l'eventail et 9,5 ft pour la membrure ;
    // ces deux niveaux ne s'equilibrent pas (membrure cd inclinee). Le modele garde 9,5 ft partout.
    expect(ecart(kips(-barre(r, 'S_ag').force), 36.1)).toBeLessThan(0.05);
    expect(ecart(kips(-barre(r, 'S_bg').force), 79.9)).toBeLessThan(0.05);
    expect(ecart(kips(-barre(r, 'S_cg').force), 68.6)).toBeLessThan(0.05);
  });

  it('tirant : 1680 kips et A_ts = 37,3 in2 a mi-portee (p. 536-537), a 1 %', () => {
    // Somme des composantes horizontales du tableau 17.3 ; l'eventail de la source etant plus
    // couche, son tirant est de 0,6 % plus faible.
    expect(ecart(kips(barre(r, 'T_ii').force), 1680)).toBeLessThan(0.01);
    expect(ecart(pouces2(barre(r, 'T_ii').requiredAs!), 37.3)).toBeLessThan(0.01);
  });

  it('pression sur l appui g : 2,36 ksi (p. 536)', () => {
    proche(ksi(noeud(r, 'N_g').bearingStress), 2.36, 0.005);
  });
});

describe('Darwin, Dolan, Nilson, Design of Concrete Structures, 15e ed., ex. 17.3 : about entaille', () => {
  const p = cas('ecole_darwin_17_3');
  const r = resoudre(p);

  it('donnees de la source : 67 kips vertical, 13 kips horizontal, plaque 4 x 10 in (p. 538)', () => {
    const a = p.nodes.find((n) => n.id === 'N_a')!;
    expect(kips(a.fy!)).toBeCloseTo(67, 9);
    expect(kips(-a.fx!)).toBeCloseTo(13, 9);
    expect(r.success, r.message).toBe(true);
    for (const n of r.nodeResults.values()) expect(n.equilibriumResidual, n.nodeId).toBeLessThan(1e-6);
  });

  it('geometrie publiee (e a 20 in) : le noeud e n est pas en equilibre, mecanisme charge refuse', () => {
    const publie = p.nodes.map((n) => (n.id === 'N_e' ? { ...n, x: 20 * M_PAR_POUCE } : n));
    const rp = resoudre(p, publie);
    expect(rp.success).toBe(false);
    expect(rp.message ?? '').toMatch(/mécanisme/);
  });

  it('efforts du tableau 17.4 (p. 539) : ab 80,5 ; ae 57,7 ; bd 67,0 ; bf 44,7 ; fg 67,0 kips', () => {
    proche(kips(-barre(r, 'S_ab').force), 80.5, 0.05);
    proche(kips(barre(r, 'T_ae').force), 57.7, 0.05);
    proche(kips(barre(r, 'T_bd').force), 67.0, 0.05);
    proche(kips(-barre(r, 'S_bf').force), 44.7, 0.05);
    proche(kips(barre(r, 'T_fg').force), 67.0, 0.05);
  });

  it('de, ef, dg : a 1,2 % du tableau 17.4 (120,8 ; 80,5 ; 100,5 kips), l ecart venant du noeud e', () => {
    // Justification : la source equilibre de, ef et dg sans les 13 kips horizontaux, qu'elle porte
    // pourtant dans ae ; le noeud e publie est faux de 1,8 kip. Equilibre exact : x_e = 20,13 in.
    const ecart = (app: number, publie: number) => Math.abs(app - publie) / publie;
    expect(ecart(kips(-barre(r, 'S_de').force), 120.8)).toBeLessThan(0.012);
    expect(ecart(kips(-barre(r, 'S_ef').force), 80.5)).toBeLessThan(0.012);
    expect(ecart(kips(barre(r, 'T_dg').force), 100.5)).toBeLessThan(0.012);
  });

  it('sections requises du tableau 17.4 : ae 1,28 ; bd 1,49 ; fg 1,49 ; dg 2,28 in2 (a 1,2 %)', () => {
    proche(pouces2(barre(r, 'T_ae').requiredAs!), 1.28, 0.005);
    proche(pouces2(barre(r, 'T_bd').requiredAs!), 1.49, 0.005);
    proche(pouces2(barre(r, 'T_fg').requiredAs!), 1.49, 0.005);
    expect(Math.abs(pouces2(barre(r, 'T_dg').requiredAs!) - 2.28) / 2.28).toBeLessThan(0.012);
  });

  it('pression sur la plaque : 1,68 ksi publies (V / A), l app prend la resultante avec les 13 kips (+1,6 %)', () => {
    // p = 67 / (4 x 10) = 1,68 ksi (p. 539). L'app rapporte la resultante charge + effort
    // horizontal (68,25 kips) a la plaque : 1,706 ksi, plus prudente de 1,6 %.
    const s = ksi(noeud(r, 'N_a').bearingStress);
    expect(s).toBeGreaterThanOrEqual(1.68 - 0.005);
    expect(s).toBeLessThan(1.68 * 1.02);
    proche(ksi(barre(r, 'S_ab').stress), 1.68, 0.005);
  });
});

describe('Structville, Design of Deep Beams (2022) : poutre-cloison selon l EN 1992-1-1', () => {
  const p = cas('ecole_structville_poutre_cloison');
  const r = resoudre(p);

  it('efforts publies (section Forces) : C23 = 993,75 kN, T35 = 596,25 kN', () => {
    expect(r.success, r.message).toBe(true);
    proche(-barre(r, 'C23').force, 993.75, 0.005);
    proche(barre(r, 'T35').force, 596.25, 0.005);
    proche(noeud(r, 'N3').ry, 795, 0.005);
  });

  it('noeud 3 CCT : sigma_Rd,max = 0,85 nu prime f_cd = 10,8 MPa (section Check strut at node 3)', () => {
    expect(noeud(r, 'N3').nodeType).toBe('CCT');
    proche(noeud(r, 'N3').designStressLimit, 10.8, 0.05);
  });

  it('contrainte de la bielle 3-2 au noeud 3 : 8,289 MPa avec w = 532,8 mm publie', () => {
    // 993,75e3 / (532,799 x 225) = 8,28955 : la source tronque a 8,289, d'ou une unite du dernier chiffre.
    proche(barre(r, 'C23').stress, 8.289, 0.001);
    // La face de la bielle gouverne le noeud 3 (la plaque de 450 mm ne porte que 7,85 MPa).
    proche(noeud(r, 'N3').bearingStress, 8.289, 0.001);
  });

  it('tirant : A_s,req = 596,25e3 / (500 / 1,15) = 1371 mm2 (section Ties), 8 HA 16 = 1608 mm2', () => {
    proche(barre(r, 'T35').requiredAs! * 100, 1371, 0.5);
    proche(barre(r, 'T35').providedAs! * 100, 1608, 0.5);
  });
});
