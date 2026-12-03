import type {
  STMNode,
  STMMember,
  ConcreteMaterial,
  SteelMaterial,
  SolverResult,
  SolverMemberResult,
  SolverNodeResult,
  NodeType
} from './stm';
import { checkEurocodeMember, checkEurocodeNode } from './eurocode2';

export function solveTruss(
  nodes: STMNode[],
  members: STMMember[],
  concreteMat: ConcreteMaterial,
  steelMat: SteelMaterial,
  concreteThickness: number = 0.30,
  dimension: '2D' | '3D' = '2D'
): SolverResult {
  const memberResultMap = new Map<string, SolverMemberResult>();
  const nodeResultMap = new Map<string, SolverNodeResult>();

  if (nodes.length < 2 || members.length < 1) {
    return {
      success: false,
      message: 'Le modèle doit comporter au moins 2 nœuds et 1 barre.',
      memberResults: memberResultMap,
      nodeResults: nodeResultMap,
      totalStrainEnergy: 0,
      totalSteelWeightEst: 0,
      maxUtilization: 0,
      isStable: false
    };
  }

  const dofPerNode = dimension === '2D' ? 2 : 3;
  const numNodes = nodes.length;
  const totalDofs = numNodes * dofPerNode;

  // Node ID to index mapping
  const nodeIndexMap = new Map<string, number>();
  nodes.forEach((n, idx) => nodeIndexMap.set(n.id, idx));

  // Determine fixed/constrained DOFs
  const isDofConstrained = new Array<boolean>(totalDofs).fill(false);
  let totalRestraints = 0;

  // Support nodes list
  const supportNodes = nodes.filter(n => n.isSupport || n.isBlockedNearSupport);

  if (dimension === '2D') {
    // Dans un modèle STM 2D (poutre haute, semelle, corbeau) :
    // - Pour éviter un déplacement de corps rigide en Y : les appuis bloquent Ry
    // - Pour éviter un déplacement de corps rigide en X : UN SEUL appui de référence bloque Rx (pin)
    // - Tous les autres appuis sont des rouleaux (roller_x) pour que la poussée des bielles
    //   soit intégralement reprise en traction par le tirant inférieur sans blocage parasite !
    let assignedRxNodeId: string | null = null;

    nodes.forEach((n, idx) => {
      const baseDof = idx * dofPerNode;
      const isSupportOrBlocked = n.isSupport || n.isBlockedNearSupport;

      if (isSupportOrBlocked) {
        if (n.supportType === 'roller_y') {
          // Bloque Rx, glisse en Y
          isDofConstrained[baseDof] = true;
          totalRestraints += 1;
        } else if (n.supportType === 'pin' || n.isBlockedNearSupport) {
          // Appui articulé fixe : bloque Rx et Ry
          isDofConstrained[baseDof] = true;     // Rx
          isDofConstrained[baseDof + 1] = true; // Ry
          totalRestraints += 2;
        } else if (n.supportType === 'roller_x') {
          // Appui rouleau en X : bloque Ry
          isDofConstrained[baseDof + 1] = true; // Ry
          totalRestraints += 1;

          // Sécurité physique : si TOUTES les barres connectées à cet appui sont purement verticales (dx = 0),
          // laisser Rx libre génère une rigidité Kxx = 0 (mécanisme flottant sans résistance).
          // Dans ce cas, la position X de l'ancrage/appui est physiquement maintenue par le massif/poteau.
          const connected = members.filter(m => m.fromNodeId === n.id || m.toNodeId === n.id);
          const hasInclinedOrHoriz = connected.some(m => {
            const otherId = m.fromNodeId === n.id ? m.toNodeId : m.fromNodeId;
            const other = nodes.find(on => on.id === otherId);
            return other && Math.abs(other.x - n.x) > 1e-4;
          });
          if (!hasInclinedOrHoriz && connected.length > 0) {
            isDofConstrained[baseDof] = true; // Rx
            totalRestraints += 1;
          }
        } else {
          // Appui par défaut sans type spécifié :
          isDofConstrained[baseDof] = true;     // Rx
          isDofConstrained[baseDof + 1] = true; // Ry
          totalRestraints += 2;
        }
      }
    });
  } else {
    // DIMENSION 3D (ex: Semelle sur 2, 3 ou 4 pieux) :
    // Les têtes de pieux bloquent verticalement Rz.
    // Pour la stabilité horizontale globale sans empêcher les tirants de travailler :
    // 1. Tous les pieux / appuis bloquent Rz (empêche translation Z, rotation autour de X et Y)
    // 2. Un pieu de référence P1 bloque Rx et Ry (empêche translation globale en X et Y)
    // 3. Un pieu secondaire P2 bloque le degré orthogonal à l'axe P1->P2 (empêche rotation globale autour de Z)
    // 4. TOUS les autres degrés de liberté horizontaux restent libres pour que les tirants
    //    entre têtes de pieux développent 100% de leur traction axiale !
    const refSupport = supportNodes[0];
    let rotSupport: STMNode | null = null;
    let yawDofToBlock: 'x' | 'y' = 'y';

    if (refSupport && supportNodes.length > 1) {
      let maxDistSq = -1;
      for (let i = 1; i < supportNodes.length; i++) {
        const sn = supportNodes[i];
        const dx = sn.x - refSupport.x;
        const dy = sn.y - refSupport.y;
        const distSq = dx * dx + dy * dy;
        if (distSq > maxDistSq) {
          maxDistSq = distSq;
          rotSupport = sn;
          // Si le vecteur est plus long en X, bloquer Ry sur rotSupport empêche le lacet autour de Z sans bloquer le tirant en X
          yawDofToBlock = Math.abs(dx) >= Math.abs(dy) ? 'y' : 'x';
        }
      }
    }

    nodes.forEach((n, idx) => {
      const baseDof = idx * dofPerNode;
      const isSupportOrBlocked = n.isSupport || n.isBlockedNearSupport;

      if (isSupportOrBlocked) {
        // Tout appui bloque Rz
        isDofConstrained[baseDof + 2] = true;
        totalRestraints += 1;

        if (refSupport && n.id === refSupport.id) {
          // Bloquer Rx et Ry sur l'appui de référence
          isDofConstrained[baseDof] = true;     // Rx
          isDofConstrained[baseDof + 1] = true; // Ry
          totalRestraints += 2;
        } else if (rotSupport && n.id === rotSupport.id) {
          // Bloquer la rotation globale en lacet autour de Z
          if (yawDofToBlock === 'y') {
            isDofConstrained[baseDof + 1] = true; // Ry
            totalRestraints += 1;
          } else {
            isDofConstrained[baseDof] = true;     // Rx
            totalRestraints += 1;
          }
        }
      }
    });

    // Si seulement 2 appuis en 3D (ex: semelle 2 pieux modélisée en 3D),
    // stabiliser le basculement hors-plan du treillis plan sans bloquer le tirant
    if (supportNodes.length === 2 && totalRestraints < 6) {
      if (rotSupport) {
        const rotIdx = nodeIndexMap.get(rotSupport.id)!;
        if (!isDofConstrained[rotIdx * dofPerNode + 1]) {
          isDofConstrained[rotIdx * dofPerNode + 1] = true; // Ry
          totalRestraints += 1;
        }
      }
      // Bloquer le DDL hors-plan Ry sur le nœud le plus haut (nœud de colonne / charge)
      const topNode = [...nodes].sort((a, b) => (b.z || b.y || 0) - (a.z || a.y || 0))[0];
      if (topNode) {
        const topIdx = nodeIndexMap.get(topNode.id)!;
        if (!isDofConstrained[topIdx * dofPerNode + 1]) {
          isDofConstrained[topIdx * dofPerNode + 1] = true; // Ry
          totalRestraints += 1;
        }
      }
    }
  }

  const minRequiredRestraints = dimension === '2D' ? 3 : 6;
  if (totalRestraints < minRequiredRestraints) {
    return {
      success: false,
      message: `Conditions d'appui insuffisantes (${totalRestraints} bloquages trouvés, minimum ${minRequiredRestraints} requis pour empêcher les mouvements de corps rigide).`,
      memberResults: memberResultMap,
      nodeResults: nodeResultMap,
      totalStrainEnergy: 0,
      totalSteelWeightEst: 0,
      maxUtilization: 0,
      isStable: false
    };
  }

  // Global stiffness matrix
  const K: number[][] = Array.from({ length: totalDofs }, () => new Array<number>(totalDofs).fill(0));
  // External load vector
  const Fext: number[] = new Array<number>(totalDofs).fill(0);

  nodes.forEach((n, idx) => {
    const baseDof = idx * dofPerNode;
    Fext[baseDof] = n.fx || 0;
    Fext[baseDof + 1] = n.fy || 0;
    if (dimension === '3D') {
      Fext[baseDof + 2] = n.fz || 0;
    }
  });

  // Calculate Member properties and assemble K
  interface MemberGeometry {
    length: number;
    dir: number[]; // [cx, cy, cz]
    EA: number;
    idx1: number;
    idx2: number;
  }

  const memberGeom = new Map<string, MemberGeometry>();

  // Young modulus estimates:
  // Es = 200 GPa = 200,000 N/mm² = 200,000,000 kN/m²
  // Ec = 33 GPa = 33,000,000 kN/m²
  // Default representative cross section area for strut/tie:
  const defaultStrutArea = concreteThickness * 0.20; // e.g. 300mm x 200mm = 0.06 m²
  const Ec = 33e6; // kN/m²
  const Es = 200e6; // kN/m²
  // For initial stiffness, tie cross-section area in steel ~ 10-20 cm²
  const defaultTieArea = 0.0015; // 15 cm² = 0.0015 m²

  members.forEach((m) => {
    const n1 = nodes[nodeIndexMap.get(m.fromNodeId)!];
    const n2 = nodes[nodeIndexMap.get(m.toNodeId)!];
    if (!n1 || !n2) return;

    const dx = n2.x - n1.x;
    const dy = n2.y - n1.y;
    const dz = dimension === '3D' ? (n2.z || 0) - (n1.z || 0) : 0;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (len < 1e-4) return;

    const cx = dx / len;
    const cy = dy / len;
    const cz = dz / len;

    // Stiffness EA
    let EA = Ec * defaultStrutArea;
    if (m.type === 'tie') {
      EA = Es * defaultTieArea;
    }

    const idx1 = nodeIndexMap.get(m.fromNodeId)!;
    const idx2 = nodeIndexMap.get(m.toNodeId)!;

    memberGeom.set(m.id, {
      length: len,
      dir: [cx, cy, cz],
      EA,
      idx1,
      idx2
    });

    const kVal = EA / len;

    const dofs1 = [idx1 * dofPerNode, idx1 * dofPerNode + 1];
    const dofs2 = [idx2 * dofPerNode, idx2 * dofPerNode + 1];
    if (dimension === '3D') {
      dofs1.push(idx1 * dofPerNode + 2);
      dofs2.push(idx2 * dofPerNode + 2);
    }

    const c = dimension === '2D' ? [cx, cy] : [cx, cy, cz];
    const allDofs = [...dofs1, ...dofs2];
    const sign = [...c.map(v => -v), ...c]; // n2 - n1 direction

    for (let i = 0; i < allDofs.length; i++) {
      for (let j = 0; j < allDofs.length; j++) {
        K[allDofs[i]][allDofs[j]] += kVal * sign[i] * sign[j];
      }
    }
  });

  // Free DOFs mapping
  const freeDofs: number[] = [];
  for (let i = 0; i < totalDofs; i++) {
    if (!isDofConstrained[i]) {
      freeDofs.push(i);
    }
  }

  const numFree = freeDofs.length;
  if (numFree === 0) {
    return {
      success: false,
      message: 'Tous les nœuds sont bloqués. Aucune résolution possible.',
      memberResults: memberResultMap,
      nodeResults: nodeResultMap,
      totalStrainEnergy: 0,
      totalSteelWeightEst: 0,
      maxUtilization: 0,
      isStable: false
    };
  }

  // Build reduced system K_free * U_free = F_free
  const K_red: number[][] = Array.from({ length: numFree }, () => new Array<number>(numFree).fill(0));
  const F_red: number[] = new Array<number>(numFree).fill(0);

  for (let i = 0; i < numFree; i++) {
    const dofI = freeDofs[i];
    F_red[i] = Fext[dofI];
    for (let j = 0; j < numFree; j++) {
      const dofJ = freeDofs[j];
      K_red[i][j] = K[dofI][dofJ];
    }
  }

  // Solve with Gaussian Elimination with partial pivoting
  let U_red = solveLinearSystem(K_red, F_red);
  let mecanismesNonCharges = 0;

  if (!U_red) {
    // Mecanisme eventuel : si les charges ne travaillent pas dans ses modes, le systeme reste compatible
    const avecMecanisme = solveAvecMecanisme(K_red, F_red);
    if (avecMecanisme) {
      U_red = avecMecanisme.U;
      mecanismesNonCharges = avecMecanisme.nbLibres;
    }
  }

  if (!U_red) {
    // Diagnostic approfondi de la singularité / instabilité
    const zeroDofNodes: { nodeId: string; dir: string; reason: string }[] = [];
    for (let i = 0; i < numFree; i++) {
      if (Math.abs(K_red[i][i]) < 1e-9) {
        const globDof = freeDofs[i];
        const nodeIdx = Math.floor(globDof / dofPerNode);
        const dirIdx = globDof % dofPerNode;
        const dirName = dimension === '2D' 
          ? (dirIdx === 0 ? 'X' : 'Y') 
          : (dirIdx === 0 ? 'X' : dirIdx === 1 ? 'Y' : 'Z');
        const node = nodes[nodeIdx];
        if (node) {
          const connected = members.filter(m => m.fromNodeId === node.id || m.toNodeId === node.id);
          let reason = '';
          if (connected.length === 0) {
            reason = 'aucun membre connecté';
          } else if (dimension === '2D' && dirName === 'X') {
            const isAllVert = connected.every(m => {
              const otherId = m.fromNodeId === node.id ? m.toNodeId : m.fromNodeId;
              const other = nodes.find(on => on.id === otherId);
              return other && Math.abs(other.x - node.x) < 1e-4;
            });
            if (isAllVert) {
              reason = 'la seule barre connectée est verticale (dx = 0) et l\'appui glisse en X';
            } else {
              reason = 'rigidité axiale nulle selon cet axe';
            }
          } else {
            reason = 'degré de liberté non repris';
          }
          zeroDofNodes.push({ nodeId: node.id, dir: dirName, reason });
        }
      }
    }

    const b = members.length;
    const j = nodes.length;
    const r = totalRestraints;
    const req = dimension === '2D' ? 2 * j : 3 * j;
    const missingBars = Math.max(0, req - (b + r));

    const details: string[] = [];
    const suggestedFixes: string[] = [];
    let cause: 'zero_dof_stiffness' | 'underconstrained_truss' | 'general_mechanism' = 'general_mechanism';

    if (zeroDofNodes.length > 0) {
      cause = 'zero_dof_stiffness';
      zeroDofNodes.forEach(z => {
        details.push(`Nœud ${z.nodeId} (axe ${z.dir}) : ${z.reason}.`);
      });
      suggestedFixes.push(`Ajouter une barre oblique ou horizontale connectée au nœud ${zeroDofNodes[0].nodeId} pour bloquer son déplacement en ${zeroDofNodes[0].dir}.`);
      suggestedFixes.push(`Ou modifier l'appui du nœud ${zeroDofNodes[0].nodeId} en appui fixe (pin) pour bloquer son déplacement.`);
    }

    if (missingBars > 0) {
      if (cause === 'general_mechanism') cause = 'underconstrained_truss';
      details.push(`Formule de Maxwell : ${b} barres + ${r} réactions = ${b + r} < ${req} requis pour ${j} nœuds. Il manque au moins ${missingBars} barre(s) pour trianguler le treillis.`);
      suggestedFixes.push(`Ajouter des diagonales de contreventement pour trianguler les panneaux quadrilatères.`);
    }

    const summaryMsg = zeroDofNodes.length > 0
      ? `Instabilité détectée sur le nœud ${zeroDofNodes.map(z => z.nodeId).join(', ')} : ${zeroDofNodes[0].reason}.`
      : missingBars > 0
      ? `Treillis sous-contraint : ${b} barres pour ${j} nœuds. Il manque ${missingBars} barre(s) de triangulation.`
      : 'Système instable ou mécanisme cinématique détecté (matrice de rigidité singulière).';

    return {
      success: false,
      message: `Mécanisme chargé : les charges ne sont pas équilibrées par les barres du treillis. ${summaryMsg} Le mécanisme cinématique est sollicité par les charges.`,
      unstableDetails: {
        cause,
        problematicNodeIds: zeroDofNodes.map(z => z.nodeId),
        details,
        suggestedFixes,
        missingBarCount: missingBars
      },
      memberResults: memberResultMap,
      nodeResults: nodeResultMap,
      totalStrainEnergy: 0,
      totalSteelWeightEst: 0,
      maxUtilization: 0,
      isStable: false
    };
  }

  // Full displacement vector U
  const U: number[] = new Array<number>(totalDofs).fill(0);
  for (let i = 0; i < numFree; i++) {
    U[freeDofs[i]] = U_red[i];
  }

  // Reactions: R = K * U - Fext
  const Reactions: number[] = new Array<number>(totalDofs).fill(0);
  for (let i = 0; i < totalDofs; i++) {
    let sum = 0;
    for (let j = 0; j < totalDofs; j++) {
      sum += K[i][j] * U[j];
    }
    Reactions[i] = sum - Fext[i];
  }

  // Calculate member normal forces N and strain energy
  let totalEnergy = 0;
  let totalSteelWeight = 0;
  let maxUtil = 0;

  // Node connected forces accumulator for equilibrium check and node classification
  const nodeForces = new Map<string, { fx: number; fy: number; fz: number; memberForces: { memberId: string; force: number; dir: number[]; aireFaceM2?: number }[] }>();
  nodes.forEach(n => {
    nodeForces.set(n.id, { fx: 0, fy: 0, fz: 0, memberForces: [] });
  });

  members.forEach((m) => {
    const geom = memberGeom.get(m.id);
    if (!geom) return;

    const base1 = geom.idx1 * dofPerNode;
    const base2 = geom.idx2 * dofPerNode;

    const u1 = [U[base1], U[base1 + 1], dimension === '3D' ? U[base1 + 2] : 0];
    const u2 = [U[base2], U[base2 + 1], dimension === '3D' ? U[base2 + 2] : 0];

    const deltaU = (u2[0] - u1[0]) * geom.dir[0] +
                   (u2[1] - u1[1]) * geom.dir[1] +
                   (u2[2] - u1[2]) * geom.dir[2];

    const force = (geom.EA / geom.length) * deltaU; // kN (+ = tension, - = compression)
    const isCompression = force < -0.001;
    const isTension = force > 0.001;

    // Strain: deltaL / L in mm/m
    const axialStrain = (deltaU / geom.length) * 1000;

    // Work / Strain Energy: 0.5 * |F| * |deltaL| (in Joules = kN * m * 1000)
    const energy = 0.5 * Math.abs(force) * Math.abs(deltaU) * 1000;
    totalEnergy += energy;

    // Eurocode 2 verification
    const ecCheck = checkEurocodeMember(
      force,
      geom.length,
      m,
      concreteMat,
      steelMat,
      concreteThickness
    );

    if (ecCheck.utilizationRatio > maxUtil) {
      maxUtil = ecCheck.utilizationRatio;
    }

    if (ecCheck.requiredAs) {
      // Estimate steel mass: density = 7850 kg/m³
      // As in cm² -> m²: As * 1e-4
      const volumeM3 = (ecCheck.requiredAs * 1e-4) * geom.length;
      totalSteelWeight += volumeM3 * 7850;
    }

    memberResultMap.set(m.id, {
      memberId: m.id,
      force,
      stress: ecCheck.stress,
      axialStrain,
      length: geom.length,
      isCompression,
      designCapacity: ecCheck.designCapacity,
      utilizationRatio: ecCheck.utilizationRatio,
      requiredAs: ecCheck.requiredAs,
      providedAs: ecCheck.providedAs,
      suggestedRebar: ecCheck.suggestedRebar,
      anchorageLengthMm: ecCheck.anchorageLengthMm,
      designStressLimit: ecCheck.designStressLimit,
      effectiveWidthRequired: ecCheck.effectiveWidthRequired,
      effectiveWidthActual: ecCheck.effectiveWidthActual,
      status: ecCheck.status,
      notes: ecCheck.notes
    });

    // Face de la bielle au noeud (EC2 6.5.4) : seulement si sa largeur est donnee.
    const aireFaceM2 = m.effectiveWidth ? m.effectiveWidth * (m.thickness || concreteThickness) : undefined;

    // Record force on node 1 (pulls towards node 2 if tension force > 0)
    const nf1 = nodeForces.get(m.fromNodeId);
    if (nf1) {
      nf1.fx += force * geom.dir[0];
      nf1.fy += force * geom.dir[1];
      nf1.fz += force * geom.dir[2];
      nf1.memberForces.push({ memberId: m.id, force, dir: [geom.dir[0], geom.dir[1], geom.dir[2]], aireFaceM2 });
    }

    // Record force on node 2 (pulls towards node 1 if tension force > 0)
    const nf2 = nodeForces.get(m.toNodeId);
    if (nf2) {
      nf2.fx -= force * geom.dir[0];
      nf2.fy -= force * geom.dir[1];
      nf2.fz -= force * geom.dir[2];
      nf2.memberForces.push({ memberId: m.id, force, dir: [-geom.dir[0], -geom.dir[1], -geom.dir[2]], aireFaceM2 });
    }
  });

  // Distance au pieu/appui circulaire voisin le plus proche (pour la vérification
  // d'aire partiellement chargée EC2 §6.7, en complément — jamais en remplacement — de
  // la vérification de nœud §6.5.4)
  const circularSupportNodes = nodes.filter(n => n.isSupport && n.bearingShape === 'circular');
  const nearestCircularSpacing = new Map<string, number>();
  circularSupportNodes.forEach(n1 => {
    let minDist = Infinity;
    circularSupportNodes.forEach(n2 => {
      if (n1.id === n2.id) return;
      const d = Math.hypot(n2.x - n1.x, n2.y - n1.y, dimension === '3D' ? (n2.z || 0) - (n1.z || 0) : 0);
      if (d < minDist) minDist = d;
    });
    if (minDist < Infinity) nearestCircularSpacing.set(n1.id, minDist);
  });

  // Process nodes, calculate equilibrium residual and verify nodal stress
  let totalRx = 0;
  let totalRy = 0;
  let totalRz = 0;
  let totalFx = 0;
  let totalFy = 0;
  let totalFz = 0;

  nodes.forEach((n, idx) => {
    const baseDof = idx * dofPerNode;
    const rx = isDofConstrained[baseDof] ? Reactions[baseDof] : 0;
    const ry = isDofConstrained[baseDof + 1] ? Reactions[baseDof + 1] : 0;
    const rz = (dimension === '3D' && isDofConstrained[baseDof + 2]) ? Reactions[baseDof + 2] : 0;

    totalRx += rx;
    totalRy += ry;
    totalRz += rz;
    totalFx += n.fx || 0;
    totalFy += n.fy || 0;
    totalFz += n.fz || 0;

    const nf = nodeForces.get(n.id);
    // nf cumule les efforts que les barres EXERCENT sur le noeud (+F.dir sur
    // le noeud origine, -F.dir sur le noeud extremite) : l'equilibre s'ecrit
    // charge + reaction + efforts des barres = 0. Le signe moins qui figurait
    // ici rendait un residu egal au double de la resultante des barres.
    const sumFx = (n.fx || 0) + rx + (nf ? nf.fx : 0);
    const sumFy = (n.fy || 0) + ry + (nf ? nf.fy : 0);
    const sumFz = (n.fz || 0) + rz + (nf ? nf.fz : 0);
    const residual = Math.sqrt(sumFx * sumFx + sumFy * sumFy + sumFz * sumFz);

    // Auto classify node type (CCC, CCT, CTT) based on incident member forces
    let tensionCount = 0;
    let compressionCount = 0;
    if (nf) {
      nf.memberForces.forEach(mf => {
        if (mf.force > 0.05) tensionCount++;
        else if (mf.force < -0.05) compressionCount++;
      });
    }

    let detectedType: NodeType = 'CCC';
    if (tensionCount === 0) detectedType = 'CCC';
    else if (tensionCount === 1) detectedType = 'CCT';
    else detectedType = 'CTT'; // EC2 6.5.4 ne distingue pas au-delà de 2 tirants ancrés

    const finalNodeType = (n.nodeType && n.nodeType !== 'AUTO') ? n.nodeType : detectedType;

    // Verify Eurocode nodal stress
    const nodeCheck = checkEurocodeNode(
      n,
      finalNodeType,
      rx,
      ry,
      rz,
      nf ? nf.memberForces : [],
      concreteMat,
      concreteThickness,
      nearestCircularSpacing.get(n.id)
    );

    nodeResultMap.set(n.id, {
      nodeId: n.id,
      rx,
      ry,
      rz,
      equilibriumResidual: residual,
      nodeType: finalNodeType,
      designStressLimit: nodeCheck.designStressLimit,
      bearingStress: nodeCheck.bearingStress,
      bearingUtilization: nodeCheck.bearingUtilization,
      requiredBearingArea: nodeCheck.requiredBearingArea,
      actualBearingArea: nodeCheck.actualBearingArea,
      localBearingLimit: nodeCheck.localBearingLimit,
      localBearingUtilization: nodeCheck.localBearingUtilization,
      effortFace: nodeCheck.effortFace,
      aireFace: nodeCheck.aireFace,
      bielleFace: nodeCheck.bielleFace,
      status: nodeCheck.status
    });
  });

  return {
    success: true,
    message: 'Résolution par éléments finis du treillis réussie. Équilibre nodal vérifié.',
    memberResults: memberResultMap,
    nodeResults: nodeResultMap,
    totalStrainEnergy: totalEnergy,
    totalSteelWeightEst: totalSteelWeight,
    maxUtilization: maxUtil,
    isStable: true,
    totalRx,
    totalRy,
    totalRz,
    totalFx,
    totalFy,
    totalFz,
    mecanismesNonCharges
  };
}

/** Tolerance RELATIVE de pivot : rapportee au plus grand terme diagonal. */
const PIVOT_RELATIF = 1e-10;
/** Residu relatif admis sur K.U = F apres resolution. */
const RESIDU_RELATIF = 1e-8;

/**
 * Elimination de Gauss avec pivot partiel.
 *
 * Deux gardes contre un mecanisme que les arrondis masquent :
 * - le seuil de pivot est RELATIF a l'echelle de la matrice. Un seuil absolu
 *   (1e-10 sur des raideurs de l'ordre de 1e6 kN/m) laissait passer les pivots
 *   residuels d'une matrice singuliere en arithmetique exacte ;
 * - le residu ||K.U - F|| est controle apres coup : une solution qui ne
 *   verifie pas le systeme n'est pas une solution, meme si l'elimination est
 *   allee a son terme.
 * Sans elles, un treillis instable (sous-structure tenue par deux barres)
 * rendait des efforts arbitraires, de plusieurs fois la charge, annonces comme
 * un succes.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map(row => [...row]);
  const x = [...b];

  let echelle = 0;
  for (let i = 0; i < n; i++) echelle = Math.max(echelle, Math.abs(A[i][i]));
  const seuilPivot = Math.max(1e-10, PIVOT_RELATIF * echelle);

  for (let p = 0; p < n; p++) {
    // Find pivot
    let maxRow = p;
    let maxVal = Math.abs(M[p][p]);
    for (let i = p + 1; i < n; i++) {
      if (Math.abs(M[i][p]) > maxVal) {
        maxVal = Math.abs(M[i][p]);
        maxRow = i;
      }
    }

    if (maxVal < seuilPivot) {
      return null; // Matrice singuliere (mecanisme)
    }

    // Swap rows
    if (maxRow !== p) {
      const tmpRow = M[p];
      M[p] = M[maxRow];
      M[maxRow] = tmpRow;

      const tmpB = x[p];
      x[p] = x[maxRow];
      x[maxRow] = tmpB;
    }

    // Eliminate below
    for (let i = p + 1; i < n; i++) {
      const alpha = M[i][p] / M[p][p];
      x[i] -= alpha * x[p];
      for (let j = p; j < n; j++) {
        M[i][j] -= alpha * M[p][j];
      }
    }
  }

  // Back substitution
  const res = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = 0;
    for (let j = i + 1; j < n; j++) {
      sum += M[i][j] * res[j];
    }
    res[i] = (x[i] - sum) / M[i][i];
  }

  // Controle a posteriori : K.U doit rendre F.
  let normeF = 0;
  let normeR = 0;
  for (let i = 0; i < n; i++) {
    let ku = 0;
    for (let j = 0; j < n; j++) ku += A[i][j] * res[j];
    normeF = Math.max(normeF, Math.abs(b[i]));
    normeR = Math.max(normeR, Math.abs(ku - b[i]));
  }
  if (!res.every(Number.isFinite) || normeR > RESIDU_RELATIF * Math.max(normeF, 1)) {
    return null;
  }

  return res;
}

/**
 * Elimination de Gauss avec pivot partiel pour un systeme singulier.
 *
 * Une colonne sans pivot (inferieur au seuil relatif) est une inconnue libre :
 * elle est fixee a 0 et l'elimination continue. A la fin, la compatibilite est
 * verifiee : ||K.U - F|| <= 1e-9 * max(||F||, 1). Rend { U, nbLibres }, ou null
 * si le systeme est incompatible (charges travaillant dans un mecanisme).
 */
function solveAvecMecanisme(A: number[][], b: number[]): { U: number[]; nbLibres: number } | null {
  const n = b.length;
  const M = A.map(row => [...row]);
  const x = [...b];

  let echelle = 0;
  for (let i = 0; i < n; i++) echelle = Math.max(echelle, Math.abs(A[i][i]));
  const seuilPivot = Math.max(1e-10, PIVOT_RELATIF * echelle);

  const colonnePivot: number[] = []; // colonnePivot[r] : colonne du pivot de la ligne r
  const libre = new Array<boolean>(n).fill(false);
  let r = 0;

  for (let c = 0; c < n; c++) {
    let maxRow = r;
    let maxVal = 0;
    for (let i = r; i < n; i++) {
      if (Math.abs(M[i][c]) > maxVal) {
        maxVal = Math.abs(M[i][c]);
        maxRow = i;
      }
    }

    if (maxVal < seuilPivot) {
      libre[c] = true; // inconnue libre : fixee a 0, la ligne r reste pour la colonne suivante
      continue;
    }

    if (maxRow !== r) {
      const tmpRow = M[r];
      M[r] = M[maxRow];
      M[maxRow] = tmpRow;
      const tmpB = x[r];
      x[r] = x[maxRow];
      x[maxRow] = tmpB;
    }

    for (let i = r + 1; i < n; i++) {
      const alpha = M[i][c] / M[r][c];
      x[i] -= alpha * x[r];
      for (let j = c; j < n; j++) {
        M[i][j] -= alpha * M[r][j];
      }
    }

    colonnePivot.push(c);
    r++;
  }

  // Remontee : les inconnues libres restent a 0
  const U = new Array<number>(n).fill(0);
  for (let k = colonnePivot.length - 1; k >= 0; k--) {
    const c = colonnePivot[k];
    let sum = 0;
    for (let j = c + 1; j < n; j++) {
      sum += M[k][j] * U[j];
    }
    U[c] = (x[k] - sum) / M[k][c];
  }

  // Controle de compatibilite a posteriori
  let residu2 = 0;
  let normeF2 = 0;
  for (let i = 0; i < n; i++) {
    let ku = 0;
    for (let j = 0; j < n; j++) ku += A[i][j] * U[j];
    residu2 += (ku - b[i]) * (ku - b[i]);
    normeF2 += b[i] * b[i];
  }
  if (!U.every(Number.isFinite) || Math.sqrt(residu2) > 1e-9 * Math.max(Math.sqrt(normeF2), 1)) {
    return null;
  }

  return { U, nbLibres: libre.filter(Boolean).length };
}
