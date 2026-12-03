# Poutre-cloison à deux charges — Darwin, Dolan, Nilson, ex. 17.1

**Source** : D. Darwin, C. W. Dolan, A. H. Nilson, *Design of Concrete Structures*,
15ᵉ éd., McGraw-Hill, 2016, chapitre 17, exemple 17.1, p. 531-534, figure 17.14.
Code de la source : ACI 318-14.
**Modèle de l'app** : « Cas d'école : poutre-cloison à deux charges (Darwin et al., ex. 17.1) »
(`ecole_darwin_17_1`, `src/casEcole.ts`).

## Données (p. 531)

| Grandeur | Source | Modèle (SI) |
|---|---|---|
| Portée entre axes d'appuis | 36 ft | 10,973 m |
| Hauteur, épaisseur | 12 ft, 24 in | 3,658 m, 0,610 m |
| Charges (deux poteaux 24 × 24 in aux tiers) | 2 × 1200 kips | 2 × 5337,9 kN |
| Béton, acier | f′c = 5000 psi, f_y = 60 ksi | 34,47 MPa, 413,69 MPa |
| Facteur de résistance des tirants | φ = 0,75 | γs = 1/φ = 1,333 |
| Treillis final | θ = 38,0° retenu (p. 533) | z = 12 ft × tan 38,0° = 2,858 m |
| Largeurs publiées | bielle ab 39,0 in, bielle ac 30,7 in | reprises |
| Tirant retenu | 22 No. 11, 34,3 in² | repris |

## Résultats

| Grandeur | Source | App | Écart |
|---|---|---|---|
| Bielle d'about ab, cd (θ = 38,0°) | 1949 kips (p. 533) | 1949,12 kips | 0,01 % |
| Bielle horizontale ac | 1536 kips (p. 533) | 1535,93 kips | 0,00 % |
| Tirant bd | 1536 kips (p. 533) | 1535,93 kips | 0,00 % |
| Réactions | 1200 kips | 1200,00 kips | 0 |
| Treillis d'essai à 0,8 h = 9,6 ft : bielle | 1921 kips (p. 532) | 1920,9 kips | 0,00 % |
| Treillis d'essai : tirant et bielle horizontale | 1500 kips (p. 532) | 1500,0 kips | 0 |
| A_ts = F / (φ f_y) | 34,1 in² (p. 533) | 34,13 in² (220,2 cm²) | 0,1 % |
| Pression sous poteau, nœud a | 2,08 ksi (p. 533) | 2,085 ksi (face de la bielle ac) | 0,2 % |
| Pression sur appui, nœud b | 2,08 ksi | 2,083 ksi (face d'appui) | 0,2 % |
| Contrainte dans les bielles de largeur publiée | 2,08 ksi (nœud hydrostatique) | 2,082 et 2,085 ksi | < 0,3 % |

**Écart corrigé** : avant la correction de ce lot, l'app rapportait la bielle de 1949 kips à la
plaque du poteau, soit 3,38 ksi au lieu de 2,08 ksi (+ 62 %). Voir le [README](README.md).

## Limites EN 1992-1-1 (non publiées par la source)

La source vérifie selon l'ACI (f_ce = 0,75 × 0,85 β_n f′c : 3,19 ksi en C-C-C,
2,55 ksi en C-C-T). L'app applique l'EN 1992-1-1 6.5.4 avec les k recommandés et
α_cc = 1,0, γc = 1,5 : ν′ = 0,862, f_cd = 22,98 MPa.

| Nœud | Type | σ_Rd,max app | σ app | Taux |
|---|---|---|---|---|
| a, c (charges) | CCC | 19,81 MPa | 14,37 MPa | 0,73 |
| b, d (appuis) | CCT | 16,84 MPa | 14,36 MPa | 0,85 |

Les bielles d'about, déclarées en bouteille (« bottle-shaped » dans la source), sont
vérifiées avec traction transversale, 0,6 ν′ f_cd = 11,89 MPa (EN 1992-1-1 6.5.2(2)) :
avec la largeur de 39,0 in publiée, la contrainte de 14,36 MPa la dépasse (taux 1,21).
L'app **constate** ce dépassement : l'ACI admet 0,75 × 0,85 × 0,75 f′c = 16,5 MPa pour la
même bielle, l'EN 1992-1-1 est ici plus sévère.
