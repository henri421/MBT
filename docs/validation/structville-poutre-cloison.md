# Poutre-cloison selon l'EN 1992-1-1 — Structville

**Source** : U. Obinna, *Design of Deep Beams*, Structville, 28 mars 2022,
<https://structville.com/2022/03/design-of-deep-beams.html>, section « Worked Example on
Deep Beam Design ». Code de la source : EN 1992-1-1 (bras de levier et largeur de nœud
tirés du Model Code 90).
**Modèle de l'app** : « Cas d'école : poutre-cloison EC2 (Structville, 2022) »
(`ecole_structville_poutre_cloison`, `src/casEcole.ts`).

Source de second rang (article en ligne, non relu par un comité) : elle est retenue parce
qu'elle publie une limite σ_Rd,max calculée selon l'EN 1992-1-1, ce que ne font pas les
exemples ACI. Ses deux erreurs d'arithmétique sont signalées plus bas.

## Données

| Grandeur | Source | Modèle |
|---|---|---|
| Voile-poutre | 6450 × 3000 mm, épaisseur 225 mm | repris |
| Appuis | poteaux de 450 mm | plaques de 450 mm, axes à 0 et 6,0 m |
| Charges ELU | 2 × 795 kN aux quarts de portée | nœuds à 1,5 et 4,5 m |
| Bras de levier | z = 2000 mm, tan θ = 2000 / 1500, θ = 53,13° | repris |
| Béton | C25/30, α_cc = 0,85, γ = 1,5 | repris |
| Acier | f_yk = 500 MPa, f_yd = 500/1,15 | repris |
| Largeur de bielle au nœud 3 | 532,8 mm (section « Check strut at node 3 ») | reprise |
| Tirant | 8 HA 16 = 1608 mm² | repris |

La source ne donne pas de plaque sous les charges, réparties sur toute la longueur : le
modèle attribue à chaque nœud de charge la moitié de la longueur, 3225 mm.

## Résultats

| Grandeur | Source | App | Écart |
|---|---|---|---|
| Bielle C23 | 993,75 kN | 993,75 kN | 0 |
| Tirant T35 | 596,25 kN | 596,25 kN | 0 |
| Réaction au nœud 3 | 795 kN | 795,00 kN | 0 |
| σ_Rd,max nœud 3 (CCT, 0,85 ν′ f_cd) | 10,8 MPa | 10,8375 MPa | 0,3 % (arrondi de la source) |
| Contrainte de la bielle 3-2 au nœud 3 | 8,289 MPa | 8,2896 MPa | 0,01 % (troncature de la source) |
| A_s,req du tirant | 1371 mm² | 1371,4 mm² | 0,03 % |
| A_s retenue | 1608 mm² | 1608 mm² | 0 |

Au nœud 3, l'app rend la plus forte des deux faces : la face de la bielle (8,29 MPa)
l'emporte sur la plaque de 450 mm (795 kN / (450 × 225) = 7,85 MPa). C'est la face que
vérifie la source.

## Erreurs relevées dans la source

- La largeur de bielle au nœud 3 est écrite (450 − 144) sin 53,13° + 360 cos 53,13° = 532,8 mm,
  alors que ces termes donnent 460,8 mm. Le modèle reprend 532,8 mm, valeur sur laquelle
  la source conclut ; avec 460,8 mm, la contrainte serait de 9,6 MPa, encore inférieure à 10,8 MPa.
- L'armature minimale de voile « 0,2 % A_c par face » y vaut 675 mm²/m ; 0,2 % × 1000 × 225
  donne 450 mm²/m. Hors du champ de l'app (bielles et tirants), sans effet sur ce cas.
