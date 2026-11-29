/**
 * Classeur Excel (fiche 11.3, T5/T6, mode valeurs) : les formules du classeur
 * disent la meme chose que le noyau sur tous les modeles de depart et sur des
 * cas limites, le gabarit commun est respecte, les valeurs figees sont celles
 * du noyau, et la version anglaise ne garde aucun reste de francais.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { classeurDeCalcul as classeurXlsx, constatsAffichage, definirLangue, ecartsDeConcordance, verifierGabaritXlsx, type ClasseurCalcul } from 'aedificium-ui';
import { PRESETS } from '../../src/index';
import { calculer, modeleDepuisPrereglage, type ModeleMbt } from '../../app/src/modele';
import { classeurDuCalcul, fichierExcel } from '../../app/src/excel';

const INFOS = { titre: 'Bielles et tirants', projet: 'Essai', element: 'Corbeau C1', date: '2026-11-29' };

afterEach(() => definirLangue('fr'));

function classeur(m: ModeleMbt): ClasseurCalcul {
  return classeurDuCalcul(m, calculer(m), INFOS);
}

const lignesCalcul = (c: ClasseurCalcul) => c.calcul.flatMap((g) => g.lignes);

describe('concordance du classeur avec le noyau', () => {
  for (const p of PRESETS) {
    it(`modele ${p.id}`, () => {
      const m = modeleDepuisPrereglage(p);
      const c = classeur(m);
      expect(ecartsDeConcordance(c)).toEqual([]);
      expect(verifierGabaritXlsx(classeurXlsx(c))).toEqual([]);
      if (calculer(m).isStable) expect(c.verifications.length).toBeGreaterThan(0);
    });
  }

  it('cas non conforme : charge doublee', () => {
    const m = modeleDepuisPrereglage(PRESETS[0]);
    m.noeuds = m.noeuds.map((n) => ({ ...n, fx: (n.fx ?? 0) * 40, fy: (n.fy ?? 0) * 40 }));
    const r = calculer(m);
    expect(r.maxUtilization).toBeGreaterThan(1);
    const c = classeurDuCalcul(m, r, INFOS);
    expect(ecartsDeConcordance(c)).toEqual([]);
    expect(verifierGabaritXlsx(classeurXlsx(c))).toEqual([]);
  });

  it('beton C80 et barres de 40 mm : plafond d adherence et eta_2 < 1', () => {
    const m = modeleDepuisPrereglage(PRESETS[0]);
    m.materiauBeton = { ...m.materiauBeton, fck: 80 };
    m.barres = m.barres.map((b) => (b.type === 'tie' ? { ...b, barDiameter: 40, rebarConfig: undefined } : b));
    const c = classeur(m);
    expect(ecartsDeConcordance(c)).toEqual([]);
    expect(lignesCalcul(c).some((l) => l.nom.startsWith('eta2_') && l.valeur < 1)).toBe(true);
    expect(verifierGabaritXlsx(classeurXlsx(c))).toEqual([]);
  });

  it('tirant comprime : resistance nulle, verification non conforme, gabarit respecte', () => {
    const m = modeleDepuisPrereglage(PRESETS[0]);
    m.barres = m.barres.map((b) => (b.type === 'strut' ? { ...b, type: 'tie' as const } : b));
    const r = calculer(m);
    const nulles = [...r.memberResults.values()].filter((x) => x.requiredAs === undefined && x.designCapacity === 0);
    expect(nulles.length).toBeGreaterThan(0);
    const c = classeurDuCalcul(m, r, INFOS);
    expect(c.verifications.some((v) => v.valeurResistance === 0)).toBe(true);
    expect(ecartsDeConcordance(c)).toEqual([]);
    expect(verifierGabaritXlsx(classeurXlsx(c))).toEqual([]);
  });

  it('treillis instable : donnees seules', () => {
    const m = modeleDepuisPrereglage(PRESETS[0]);
    m.barres = [];
    const c = classeur(m);
    expect(c.calcul).toEqual([]);
    expect(c.verifications).toEqual([]);
    expect(c.donnees.length).toBeGreaterThan(0);
    expect(verifierGabaritXlsx(classeurXlsx(c))).toEqual([]);
  });
});

describe('valeurs figees et verifications', () => {
  it('efforts, sections, reactions et verifications egaux au noyau', () => {
    const m = modeleDepuisPrereglage(PRESETS[0]);
    const r = calculer(m);
    const c = classeurDuCalcul(m, r, INFOS);
    const lignes = new Map(lignesCalcul(c).map((l) => [l.nom, l]));
    for (const b of m.barres) {
      const res = r.memberResults.get(b.id);
      if (!res) continue;
      const nom = b.id.replace(/[^A-Za-z0-9_]/g, '_');
      expect(lignes.get(`F_Ed_${nom}`)?.valeur).toBeCloseTo(Math.abs(res.force), 9);
      expect(lignes.get(`F_Ed_${nom}`)?.formule).toBeUndefined();
      expect(lignes.get(`F_Rd_${nom}`)?.valeur).toBe(res.designCapacity);
      if (res.requiredAs !== undefined) expect(lignes.get(`l_bd_${nom}`)?.valeur).toBe(res.anchorageLengthMm);
    }
    for (const v of c.verifications) {
      expect(v.sollicitation).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
      expect(v.valeurResistance).toBeGreaterThanOrEqual(0);
    }
    // Un classeur qui contient des valeurs figees ne se retraite pas en formules : les formules existent aussi.
    expect(lignesCalcul(c).some((l) => l.formule !== undefined)).toBe(true);
  });

  it('les longueurs d ancrage sont des formules (adherence, l_b,rqd, l_b,min)', () => {
    const c = classeur(modeleDepuisPrereglage(PRESETS[0]));
    const ancrages = lignesCalcul(c).filter((l) => l.nom.startsWith('l_bd_'));
    expect(ancrages.length).toBeGreaterThan(0);
    for (const l of ancrages) expect(l.formule).toMatch(/l_brqd_.*l_bmin_/);
  });

  it('nom de fichier', () => {
    const f = fichierExcel(classeur(modeleDepuisPrereglage(PRESETS[0])));
    expect(f.nom).toBe('MBT_Corbeau-C1_2026-11-29.xlsx');
    expect(f.octets.length).toBeGreaterThan(1000);
  });
});

describe('version anglaise', () => {
  const textesDe = (c: ClasseurCalcul): string[] => [
    ...c.donnees.flatMap((g) => [g.titre, ...g.lignes.flatMap((l) => [l.grandeur, l.source ?? ''])]),
    ...c.calcul.flatMap((g) => [g.titre, ...g.lignes.flatMap((l) => [l.grandeur, l.clause ?? ''])]),
    ...c.verifications.flatMap((v) => [v.nom, v.clause ?? '']),
  ];

  for (const p of PRESETS) {
    it(`modele ${p.id} : concordance et aucun reste de francais`, () => {
      const m = modeleDepuisPrereglage(p);
      const fr = classeur(m);
      definirLangue('en');
      const en = classeur(m);
      expect(ecartsDeConcordance(en)).toEqual([]);
      expect(verifierGabaritXlsx(classeurXlsx(en))).toEqual([]);
      // Les identifiants du modele sont des donnees, pas des textes de l'app.
      const ids = [...m.noeuds.map((n) => n.id), ...m.barres.map((b) => b.id)].sort((a, b) => b.length - a.length);
      const masque = (t: string): string => ids.reduce((s, id) => s.split(id).join('ID'), t);
      const constats = constatsAffichage(textesDe(en).map(masque).join('\n'), { langue: 'en' });
      expect(constats).toEqual([]);
      // Meme structure, textes changes.
      expect(en.calcul.length).toBe(fr.calcul.length);
      expect(en.calcul.map((g) => g.titre)).not.toEqual(fr.calcul.map((g) => g.titre));
    });
  }
});
