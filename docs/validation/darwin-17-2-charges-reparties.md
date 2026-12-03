# Poutre-cloison sous charges réparties — Darwin, Dolan, Nilson, ex. 17.2

**Source** : D. Darwin, C. W. Dolan, A. H. Nilson, *Design of Concrete Structures*,
15ᵉ éd., McGraw-Hill, 2016, chapitre 17, exemple 17.2, p. 534-537, figure 17.15 et
tableau 17.3. Code de la source : ACI 318-14.
**Modèle de l'app** : « Cas d'école : poutre-cloison sous charges réparties (Darwin et al., ex. 17.2) »
(`ecole_darwin_17_2`, `src/casEcole.ts`).

## Données (p. 534-536)

| Grandeur | Source | Modèle |
|---|---|---|
| Poutre, poteaux | ceux de l'ex. 17.1 : 36 ft × 12 ft, b = 24 in, 2 × 1200 kips aux tiers | repris |
| Charge répartie | 3,96 kips/ft + poids propre 4,32 kips/ft = 8,28 kips/ft, soit 312 kips | 9 × 34,7 kips |
| Position des charges | 3 ft d'entraxe (figure 17.15b) | 3, 6, 9, 15, 18, 21, 27, 30, 33 ft |
| Bielle dg | 9,5 ft de haut, θ = 38,0° | repris |
| Éventail ag, bg, cg | 10,5 ft de haut | **9,5 ft** (voir plus bas) |
| Bielles eh, fi et suspentes bh, ci | figure 17.15b | reprises |
| Largeur de la bielle dg | 34,4 in (tableau 17.3) | reprise |
| Tirant | 24 No. 11 | 37,44 in² |
| Plaques | poteaux de 24 in ; aucune sous la charge répartie | 24 in ; 3 ft (entraxe des charges) |

### Deux niveaux de membrure qui ne s'équilibrent pas

La source fait partir l'éventail ag, bg, cg d'un niveau à 10,5 ft et la bielle dg d'un
niveau à 9,5 ft. La membrure cd entre ces deux niveaux serait inclinée, et sa composante
verticale changerait l'effort de cg de plus de 40 %. Le modèle garde le niveau de 9,5 ft pour
toute la membrure haute, celui que la source retient pour le bras de levier. L'éventail est
alors un peu plus redressé que dans la source.

## Résultats (tableau 17.3, p. 537)

| Barre | Source | App | Écart |
|---|---|---|---|
| Bielle dg | 1949 kips | 1949,12 kips | 0,0 % |
| Bielle eh | 47,8 kips | 47,80 kips | 0,0 % |
| Bielle fi | 24,0 kips | 23,90 kips | − 0,4 % (demi-charge de 17,35 kips, arrondie à 17,4 par la source) |
| Suspente bh | 34,7 kips | 34,70 kips | 0 |
| Suspente ci | 17,4 kips | 17,35 kips | − 0,3 % (même arrondi) |
| Bielle ag | 36,1 kips | 36,39 kips | + 0,8 % (éventail) |
| Bielle bg | 79,9 kips | 82,08 kips | + 2,7 % (éventail) |
| Bielle cg | 68,6 kips | 71,70 kips | + 4,5 % (éventail) |
| Tirant à mi-portée | 1680 kips (p. 536) | 1689,3 kips | + 0,6 % |
| A_ts = F / (φ f_y) | 37,3 in² (p. 537) | 37,54 in² | + 0,6 % |
| Réaction | 1200 + 312/2 = 1356 kips, arrondie à 1360 | 1356,15 kips | 0 |
| Pression sur l'appui g | 2,36 ksi (p. 536) | 2,361 ksi (face de la bielle dg) | 0,0 % |

**Tolérances** : ± ½ unité du dernier chiffre publié pour dg, bh, ci et la réaction ; 0,5 %
pour eh et fi ; 5 % pour l'éventail et 1 % pour le tirant, écarts qui viennent des deux
niveaux de membrure de la source.

## Ce que l'app constate en plus

- Avec 37,54 in² requis, les 24 No. 11 retenus (37,44 in²) sont dépassés de 0,3 % (taux 1,00) :
  la source arrive à 37,3 in² avec son éventail plus couché.
- Comme pour l'ex. 17.1, la bielle dg déclarée en bouteille dépasse la limite
  0,6 ν′ f_cd = 11,89 MPa de l'EN 1992-1-1 6.5.2(2) (taux 1,37) ; l'ACI l'admet.
- Limites EN 1992-1-1 aux nœuds : CCT 16,84 MPa, CCC 19,81 MPa, CTT 14,86 MPa ;
  taux de 0,97 à l'appui g et de 0,82 sous le poteau d.
