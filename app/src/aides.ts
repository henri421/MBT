/**
 * Textes des infobulles d'aide des champs (aedificium-ui, `brancherAides`). PUR.
 *
 * Cle : le `data-champ` ou `data-option` du champ, ou l'identifiant du champ genere
 * (voir `form.ts`). Texte [francais, anglais], lu au rendu dans la langue courante.
 * Une clause n'est citee que si elle figure deja dans la page ou le code.
 */

import { langueCourante } from 'aedificium-ui';

const AIDES: Record<string, [string, string]> = {
  // --- Page : modele et options du dessin ---
  modele: ['Modèle de départ, à choisir dans la liste. Le choisir remplace le modèle affiché.', 'Starting model, chosen from the list. Choosing it replaces the displayed model.'],
  grille: ['Affiche la grille de 5 cm du dessin, pour repérer les positions.', 'Shows the 5 cm grid of the drawing, to locate positions.'],
  angles: ['Affiche l’angle θ de chaque bielle sur le dessin.', 'Shows the angle θ of each strut on the drawing.'],
  cotes: ['Affiche les cotes du modèle sur le dessin.', 'Shows the model dimensions on the drawing.'],
  largeurs: ['Affiche la largeur w de chaque bielle sur le dessin.', 'Shows the width w of each strut on the drawing.'],
  // --- Modele : beton et acier ---
  epaisseur: ['Épaisseur du béton, perpendiculaire au plan du modèle, en m. Sert de largeur bw aux barres qui n’ont pas la leur.', 'Concrete thickness, perpendicular to the model plane, in m. Used as the width bw of the bars that have no thickness of their own.'],
  fck: ['Résistance caractéristique du béton en compression à 28 jours. De l’ordre de 25 à 50 MPa pour les bétons courants.', 'Characteristic compressive strength of the concrete at 28 days. Typically 25 to 50 MPa for common concretes.'],
  gammaC: ['Coefficient partiel de sécurité du béton, souvent 1,5 aux états limites ultimes.', 'Partial safety factor for concrete, often 1.5 at the ultimate limit states.'],
  alphaCc: ['Coefficient qui tient compte des effets de longue durée sur la résistance du béton. Valeur recommandée : 1 ; certaines annexes nationales retiennent 0,85.', 'Coefficient for long-term effects on concrete strength. Recommended value: 1; some national annexes use 0.85.'],
  fyk: ['Limite d’élasticité caractéristique de l’acier, souvent 500 MPa (B500).', 'Characteristic yield strength of the steel, often 500 MPa (B500).'],
  gammaS: ['Coefficient partiel de sécurité de l’acier, souvent 1,15.', 'Partial safety factor for steel, often 1.15.'],
  // --- Noeud choisi ---
  plaque: ['Largeur de la plaque d’appui ou de charge au nœud, en m, pour la pression localisée (§6.7). Vide : pas de plaque.', 'Width of the bearing or load plate at the node, in m, for the local pressure (§6.7). Empty: no plate.'],
  typeNoeud: ['Type du nœud selon les bielles et tirants qui y arrivent : CCC, CCT ou CTT (§6.5.4). Auto : déduit du modèle.', 'Node type, according to the struts and ties meeting there: CCC, CCT or CTT (§6.5.4). Auto: deduced from the model.'],
  fixe: ['Oui : nœud gardé à sa place pendant l’optimisation de Schlaich. Non : il peut être déplacé.', 'Yes: node kept in place during the Schlaich optimisation. No: it may be moved.'],
  // --- Barre choisie ---
  traction: ['Oui si une traction transversale fend la bielle : sa résistance est alors réduite (§6.5.2).', 'Yes if a transverse tension splits the strut: its strength is then reduced (§6.5.2).'],
  largeur: ['Largeur effective de la bielle, perpendiculaire à son axe, en m (§6.5.2).', 'Effective width of the strut, perpendicular to its axis, in m (§6.5.2).'],
  'barre-epaisseur': ['Épaisseur de la barre, en m (bw), si elle diffère de celle du béton. Vide : épaisseur du béton.', 'Thickness of the bar, in m (bw), if it differs from the concrete thickness. Empty: concrete thickness.'],
  diametre: ['Diamètre des barres du tirant, en mm. Sert à calculer la section d’acier.', 'Diameter of the tie bars, in mm. Used to compute the steel area.'],
};

/** Texte de l'aide d'une cle, dans la langue courante ; `undefined` si la cle n'a pas d'aide. */
export function aide(cle: string): string | undefined {
  const a = AIDES[cle];
  return a ? a[langueCourante() === 'en' ? 1 : 0] : undefined;
}

/** Toutes les cles qui ont une aide. */
export const CLES_AIDE: readonly string[] = Object.keys(AIDES);

/** Attribut `data-aide` d'un libelle genere, vide si la cle n'a pas d'aide. */
export const attributAide = (cle: string): string => (AIDES[cle] ? ` data-aide="${cle}"` : '');
