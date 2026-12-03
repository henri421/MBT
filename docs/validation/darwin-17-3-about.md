# About entaillé — Darwin, Dolan, Nilson, ex. 17.3

**Source** : D. Darwin, C. W. Dolan, A. H. Nilson, *Design of Concrete Structures*,
15ᵉ éd., McGraw-Hill, 2016, chapitre 17, exemple 17.3, p. 538-540, figure 17.16 et
tableau 17.4. Code de la source : ACI 318-14.
**Modèle de l'app** : « Cas d'école : about entaillé (Darwin et al., ex. 17.3) »
(`ecole_darwin_17_3`, `src/casEcole.ts`).

## Données (p. 538, figure 17.16c)

| Grandeur | Source | Modèle |
|---|---|---|
| Poutre | T préfabriquée, âme 10 in, hauteur 24 in | épaisseur 0,254 m (âme seule) |
| Entaille | 10 in de haut, 8 in de long | contour repris |
| Réaction | 67 kips vertical, 13 kips horizontal (traction) | charges au nœud a |
| Plaque d'appui | 4 × 10 in | reprise |
| Treillis (modèle 2 de la figure) | a ; b à 8 in et 12 in au-dessus ; d à 8 in sous a ; e ; f, g à 28 in | repris, sauf e |
| Coupure de la région D | non modélisée par la source | g appui fixe, f appui glissant verticalement |
| Béton, acier | f′c = 5000 psi, f_y = 60 ksi, φ = 0,75 | 34,47 MPa, 413,69 MPa, γs = 1,333 |

### Le nœud e de la source n'est pas en équilibre

Avec e à 8 + 12 = 20 in de a (figure 17.16c), les efforts publiés ne s'équilibrent pas au
nœud e : le tirant ae porte 57,7 kips (composante horizontale de ab plus les 13 kips), mais
de et ef n'en reprennent que 100,5 − 44,7 = 55,8 kips. Il manque 1,8 kip. Sur la géométrie
publiée, l'app refuse le treillis (mécanisme chargé), ce que vérifie le test.

Le modèle garde toute la géométrie publiée et place e là où l'équilibre est exact :
67 [(x − 8)/8 − (28 − x)/12] = 67 × 8/12 + 13, soit **x_e = 20,13 in** (3,3 mm plus loin).

## Résultats (tableau 17.4, p. 539)

| Barre | Source | App | Écart |
|---|---|---|---|
| Bielle ab | 80,5 kips | 80,52 kips | 0,0 % |
| Bielle bf | 44,7 kips | 44,67 kips | 0,1 % |
| Tirant ae | 57,7 kips | 57,67 kips | 0,1 % |
| Tirant bd | 67,0 kips | 67,00 kips | 0 |
| Tirant fg | 67,0 kips | 67,00 kips | 0 |
| Bielle de | 120,8 kips | 121,70 kips | + 0,7 % (nœud e) |
| Bielle ef | 80,5 kips | 80,12 kips | − 0,5 % (nœud e) |
| Tirant dg | 100,5 kips | 101,60 kips | + 1,1 % (nœud e) |

| Section requise | Source | App | Écart |
|---|---|---|---|
| ae | 1,28 in² | 1,282 in² | 0,1 % |
| bd | 1,49 in² | 1,489 in² | 0,1 % |
| fg | 1,49 in² | 1,489 in² | 0,1 % |
| dg | 2,28 in² | 2,258 in² | − 1,0 % |

Pour dg, la section publiée (2,28 in²) correspond à 102,6 kips, plus que l'effort du même
tableau (100,5 kips) : la source a pu y ajouter une part des 13 kips. L'app, en équilibre
exact, rend 101,6 kips.

**Tolérance** : ± ½ unité du dernier chiffre publié pour ab, bf, ae, bd, fg ; 1,2 % pour de,
ef et dg, écart qui vient du nœud e de la source.

## Contraintes

| Grandeur | Source | App | Écart |
|---|---|---|---|
| Pression sur la plaque, nœud a | 1,68 ksi = 67 / (4 × 10) | 1,706 ksi | + 1,6 % |
| Contrainte dans ab (largeur 4,79 in publiée) | 1,68 ksi | 1,681 ksi | 0,1 % |

La source rapporte à la plaque la seule réaction verticale ; l'app y rapporte la résultante
de 67 et 13 kips (68,25 kips), plus prudente de 1,6 %. Écart conservé et documenté.

Limites EN 1992-1-1 de l'app (non publiées par la source) : CCT 16,84 MPa, CTT 14,86 MPa ;
taux des nœuds compris entre 0,69 et 0,79.
