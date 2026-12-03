# Validation sur des cas d'école publiés

Chaque cas est un **modèle chargeable** dans l'app (menu des modèles, titres
« Cas d'école : … »), un **test d'acceptation** (`tests/validation.test.ts`) et
une page ici : données, valeurs de la source, valeurs de l'app, écart.

| Cas | Source | Code de la source | Page |
|---|---|---|---|
| Poutre-cloison à deux charges | Darwin, Dolan, Nilson, *Design of Concrete Structures*, 15ᵉ éd., McGraw-Hill, 2016, ex. 17.1, p. 531-534 | ACI 318-14 | [darwin-17-1-poutre-cloison.md](darwin-17-1-poutre-cloison.md) |
| Poutre-cloison sous charges réparties | même ouvrage, ex. 17.2, p. 534-537 | ACI 318-14 | [darwin-17-2-charges-reparties.md](darwin-17-2-charges-reparties.md) |
| About entaillé | même ouvrage, ex. 17.3, p. 538-540 | ACI 318-14 | [darwin-17-3-about.md](darwin-17-3-about.md) |
| Poutre-cloison EC2 | U. Obinna, *Design of Deep Beams*, Structville, 28 mars 2022 | EN 1992-1-1 | [structville-poutre-cloison.md](structville-poutre-cloison.md) |

## Ce qui est comparé

- **Efforts** des bielles et tirants, et réactions : c'est de la statique, indépendante du code.
- **Sections d'armatures requises** A = F / f_yd. Pour les exemples ACI, f_y = 60 ksi et
  γs = 1/φ = 1/0,75 reproduisent A = F / (φ f_y) de la source.
- **Contraintes aux nœuds** σ (effort sur la face d'appui ou sur la face de bielle) et,
  pour l'exemple EC2, la limite **σ_Rd,max** publiée. Pour les exemples ACI, les limites
  de l'app restent celles de l'EN 1992-1-1 (6.60) à (6.62) : elles sont données à titre
  d'information et ne se comparent pas aux f_ce de l'ACI.

## Tolérances

Une valeur publiée arrondie au dernier chiffre affiché est comparée à ± ½ unité de ce
chiffre (± 0,5 kip pour 1949 kips, ± 0,005 ksi pour 2,08 ksi). Les écarts plus larges sont
justifiés dans la page du cas : ils viennent tous de la source, pas de l'app.

## Écart corrigé dans l'app

Le cas 17.1 a montré que l'app rapportait **l'effort de la bielle la plus comprimée à la
plaque d'appui** (3,38 ksi sous le poteau, au lieu des 2,08 ksi publiés). L'EN 1992-1-1
6.5.4(4) et ses figures 6.26 et 6.27 limitent la contrainte sur **chaque face** du nœud,
chacune portant son propre effort : la plaque reçoit la charge ou la réaction, la face d'une
bielle reçoit l'effort de la bielle sur sa largeur. Le noyau (`checkEurocodeNode`) vérifie
désormais la face d'appui avec la résultante charge + réaction, et la face de chaque bielle de
largeur donnée avec |F| / (w t) ; la plus forte des deux est rendue, et le classeur Excel
reprend l'effort et l'aire de cette face. Un nœud intérieur sans
charge garde l'aire conventionnelle sous la bielle la plus comprimée. Tests :
`tests/eurocode2.test.ts` (§6.5.4) et `tests/validation.test.ts`.

## Lancer les tests

Depuis le dossier qui contient les dépôts : `node _banc-local/lancer.mjs MBT validation`,
ou, dans le dépôt, `npx vitest run tests/validation.test.ts`.
