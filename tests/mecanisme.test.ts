// Etape 14 §6, piste 1 : un treillis qui n'est pas stable pour TOUTES les charges se resout quand
// les charges appliquees sont equilibrees par ses barres (mecanisme non charge) : plus besoin de
// diagonales fictives a effort nul. Un mecanisme charge reste refuse. Valeurs calculees a la main.
// A ne pas modifier.
import { describe, expect, it } from 'vitest';

import type { STMMember, STMNode } from '../src/stm';
import { solveTruss } from '../src/matrixSolver';
import { B500, C30, triangle } from './fixtures';

function effort(r: ReturnType<typeof solveTruss>, id: string): number {
  const m = r.memberResults.get(id);
  if (m === undefined) throw new Error(`barre absente : ${id}`);
  return m.force;
}

/** Rectangle sans diagonale : A(0,0) appui fixe, B(4,0) rouleau, C(0,2), D(4,2) ; un mecanisme (balancement). */
function rectangle(fxC = 0): { nodes: STMNode[]; members: STMMember[] } {
  return {
    nodes: [
      { id: 'A', x: 0, y: 0, isSupport: true, supportType: 'pin' },
      { id: 'B', x: 4, y: 0, isSupport: true, supportType: 'roller_x' },
      { id: 'C', x: 0, y: 2, fy: -100, fx: fxC },
      { id: 'D', x: 4, y: 2, fy: -100 },
    ],
    members: [
      { id: 'AC', fromNodeId: 'A', toNodeId: 'C', type: 'strut' },
      { id: 'BD', fromNodeId: 'B', toNodeId: 'D', type: 'strut' },
      { id: 'CD', fromNodeId: 'C', toNodeId: 'D', type: 'auto' },
      { id: 'AB', fromNodeId: 'A', toNodeId: 'B', type: 'tie' },
    ],
  };
}

/**
 * Poutre-cloison a deux charges, panneau central sans diagonale : A(0,0) fixe, B(6,0) rouleau,
 * C(2,2) et D(4,2) charges de 100 kN. Quadrilatere A-C-D-B : un mecanisme, de vitesses
 * C (1 ; -1) et D (1 ; 1) ; travail des charges : -100 x (-1) + (-100) x 1 = 0, mecanisme non charge.
 * Statique : N_AC = N_BD = -100 / sin 45 = -141,4214 kN ; N_CD = -100 kN ; N_AB = +100 kN ;
 * R_A = R_B = 100 kN.
 */
function poutreCloison(fyD = -100): { nodes: STMNode[]; members: STMMember[] } {
  return {
    nodes: [
      { id: 'A', x: 0, y: 0, isSupport: true, supportType: 'pin' },
      { id: 'B', x: 6, y: 0, isSupport: true, supportType: 'roller_x' },
      { id: 'C', x: 2, y: 2, fy: -100 },
      { id: 'D', x: 4, y: 2, fy: fyD },
    ],
    members: [
      { id: 'AC', fromNodeId: 'A', toNodeId: 'C', type: 'strut' },
      { id: 'BD', fromNodeId: 'B', toNodeId: 'D', type: 'strut' },
      { id: 'CD', fromNodeId: 'C', toNodeId: 'D', type: 'strut' },
      { id: 'AB', fromNodeId: 'A', toNodeId: 'B', type: 'tie' },
    ],
  };
}

describe('mecanisme non charge : resolu sans diagonale fictive', () => {
  it('rectangle sous charges verticales : poteaux a -100 kN, traverses a 0', () => {
    const { nodes, members } = rectangle();
    const r = solveTruss(nodes, members, C30, B500);
    expect(r.success).toBe(true);
    expect(effort(r, 'AC')).toBeCloseTo(-100, 6);
    expect(effort(r, 'BD')).toBeCloseTo(-100, 6);
    expect(effort(r, 'CD')).toBeCloseTo(0, 6);
    expect(effort(r, 'AB')).toBeCloseTo(0, 6);
    expect(r.nodeResults.get('A')?.ry).toBeCloseTo(100, 6);
    expect(r.nodeResults.get('B')?.ry).toBeCloseTo(100, 6);
    expect(r.mecanismesNonCharges).toBe(1);
    for (const n of r.nodeResults.values()) expect(n.equilibriumResidual).toBeLessThan(1e-6);
  });

  it('poutre-cloison a deux charges sans diagonale centrale : efforts de la statique', () => {
    const { nodes, members } = poutreCloison();
    const r = solveTruss(nodes, members, C30, B500);
    expect(r.success).toBe(true);
    expect(effort(r, 'AC')).toBeCloseTo(-141.421356, 5);
    expect(effort(r, 'BD')).toBeCloseTo(-141.421356, 5);
    expect(effort(r, 'CD')).toBeCloseTo(-100, 5);
    expect(effort(r, 'AB')).toBeCloseTo(100, 5);
    expect(r.nodeResults.get('A')?.ry).toBeCloseTo(100, 6);
    expect(r.nodeResults.get('B')?.ry).toBeCloseTo(100, 6);
    expect(r.mecanismesNonCharges).toBe(1);
    expect(r.isStable).toBe(true);
    for (const n of r.nodeResults.values()) expect(n.equilibriumResidual).toBeLessThan(1e-6);
  });

  it('memes efforts qu avec une diagonale fictive ajoutee (qui reste a effort nul)', () => {
    const { nodes, members } = poutreCloison();
    const avec = solveTruss(nodes, [...members, { id: 'AD', fromNodeId: 'A', toNodeId: 'D', type: 'auto' }], C30, B500);
    const sans = solveTruss(nodes, members, C30, B500);
    expect(avec.success).toBe(true);
    expect(effort(avec, 'AD')).toBeCloseTo(0, 6);
    for (const id of ['AC', 'BD', 'CD', 'AB']) expect(effort(sans, id)).toBeCloseTo(effort(avec, id), 6);
    expect(avec.mecanismesNonCharges ?? 0).toBe(0);
  });
});

describe('mecanisme charge : refuse', () => {
  it('rectangle avec une charge horizontale : charges non equilibrees, message clair', () => {
    const { nodes, members } = rectangle(10);
    const r = solveTruss(nodes, members, C30, B500);
    expect(r.success).toBe(false);
    expect(r.message ?? '').toMatch(/mécanisme/);
    expect(r.message ?? '').toMatch(/équilibr/);
  });

  it('poutre-cloison a charges inegales : le mecanisme travaille, refuse', () => {
    const { nodes, members } = poutreCloison(-60);
    const r = solveTruss(nodes, members, C30, B500);
    expect(r.success).toBe(false);
    expect(r.message ?? '').toMatch(/mécanisme/);
  });
});

describe('treillis stable : inchange', () => {
  it('triangle : aucun mecanisme', () => {
    const { nodes, members } = triangle();
    const r = solveTruss(nodes, members, C30, B500);
    expect(r.success).toBe(true);
    expect(r.mecanismesNonCharges ?? 0).toBe(0);
  });
});
