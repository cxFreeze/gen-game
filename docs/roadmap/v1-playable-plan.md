# Plan v1 jouable

Document de référence pour transformer le prototype en une v1 jouable. Il décrit le design, l'architecture, les modèles 3D, l'ordre d'implémentation et les critères de fin. Toutes les valeurs chiffrées sont des valeurs de départ : elles vivent dans des fichiers de configuration et seront ajustées après les premiers essais.

- **Rédigé le** : 2026-12-22, à partir du commit `6443ca2`.
- **Statut** : décisions et hypothèses de la section 2 validées le 2026-12-22 ; les lots 0 à 8 sont implémentés (branche `feat/v1-playable`, 2026-12-23). Les écarts entre ce plan et le code sont décrits dans la documentation de chaque domaine, sous `docs/`.
- **Langue** : le plan est en français ; les identifiants, les noms de fichiers et la documentation technique de `docs/` restent en anglais, comme le reste du dépôt.

## Sommaire

1. [Objectif et boucle de jeu](#1-objectif-et-boucle-de-jeu)
2. [Décisions et hypothèses](#2-décisions-et-hypothèses)
3. [Contraintes du projet](#3-contraintes-du-projet)
4. [État actuel du prototype](#4-état-actuel-du-prototype)
5. [Design du jeu](#5-design-du-jeu)
6. [Interface](#6-interface)
7. [Architecture technique](#7-architecture-technique)
8. [Modèles 3D et animations](#8-modèles-3d-et-animations)
9. [Lots d'implémentation](#9-lots-dimplémentation)
10. [Tests](#10-tests)
11. [Documentation à écrire](#11-documentation-à-écrire)
12. [Risques et limites](#12-risques-et-limites)
13. [Annexe A : textes des dialogues](#annexe-a--textes-des-dialogues)
14. [Annexe B : tables d'équilibrage](#annexe-b--tables-déquilibrage)

---

## 1. Objectif et boucle de jeu

Le jeu est un rogue-lite vu de dessus. Un canard, dernier guerrier de son village, part enquêter sur l'invasion des blobs.

**Boucle d'un run (une « journée »)** :

1. Le canard se réveille au village. Il parle aux PNJ, dépense ses cristaux chez le sorcier, achète au plus une amélioration d'arme chez l'armurier.
2. Il suit les routes vers l'est. Il nettoie des camps, des hameaux et des villes occupés par les blobs.
3. Chaque lieu nettoyé fait apparaître un coffre : cœurs, réceptacles de cœur, bouclier, cristaux ou objet puissant.
4. Les objets puissants transforment l'arme pour le run en cours. Le héros est toujours le canard ; ce qui change d'un run à l'autre, c'est la combinaison d'objets, donc la façon dont son fusil tire.
5. Au bout du monde, le repaire du Roi Blob. Le battre termine le niveau 1.
6. À la mort (ou à la victoire), la Cloche de Rappel ramène le canard au village. Les objets du run sont perdus, les cristaux sont gardés, le monde est redessiné.

**Deux progressions** :

| Progression | Durée | Force | Source |
|---|---|---|---|
| Objets puissants | Le run | Forte | Coffres, armurier |
| Améliorations du sorcier | Permanente | Très faible par niveau, cumulative | Cristaux |

**Durée visée** : 20 à 30 minutes pour un run complet ; 3 à 10 minutes pour un run raté en début de progression.

---

## 2. Décisions et hypothèses

### 2.1 Décisions validées

| Sujet | Décision |
|---|---|
| Tir vers l'arrière | **Arc avant.** En courant, le corps suit le déplacement ; la tête et le fusil pivotent vers la visée jusqu'à ±100°. Au-delà, pas de tir. À l'arrêt, le corps se tourne vers la visée. |
| Cristaux à la mort | **Tout est gardé.** Un cristal est acquis dès qu'il est ramassé. Seuls les objets du run sont perdus. |
| Rôle de l'armurier | **Mod de départ.** Une fois par run, il propose 3 améliorations d'arme simples tirées au sort ; le joueur en achète une au plus. |
| Langue | **Système de traduction fr/en.** Tout texte affiché passe par ce système. « J'aime le Saindoux ! » en français, « I love lard! » en anglais. |

### 2.2 Hypothèses validées

Proposées avec le plan, relues et corrigées le 2026-12-22 (H5, H10 et H11 ont changé à cette relecture).

| # | Hypothèse | Raison |
|---|---|---|
| H1 | La monnaie permanente s'appelle **Cristaux** (*Crystals*). | Lisible dans les deux langues ; le sorcier les « distille ». |
| H2 | Les noms : village **Reedwick** (fr : **Val-Roseau**), maire **Barnaby** (bouc), sorcier **Ozric** (grenouille), armurière **Berta** (ourse), astrologue **Fred** (porc), villageois **Pip** (lapin) et **Rusty** (renard). | Silhouettes de tête très différentes, faciles à reconnaître en low poly. |
| H3 | Le héros n'a pas de nom ; les PNJ l'appellent « my friend », « last warrior ». | Le joueur est muet et non nommé. |
| H4 | Pas de porte fermée devant le boss : le repaire est toujours accessible. La difficulté seule le protège. | Demandé : « assez compliqué pour ne pas le battre sans objets ». |
| H5 | Une partie des hameaux est paisible, avec un petit coffre en bois gratuit ; les autres sont occupés par les blobs et se nettoient comme un camp. | Le joueur ne sait pas d'avance ce qu'il trouvera au bout d'une route. |
| H6 | Un run abandonné depuis le menu pause compte comme une mort : objets perdus, cristaux gardés. | Cohérent avec la règle des cristaux. |
| H7 | Recommencer un run relance toute la session (moteur, modèles), comme le *Replay* actuel. | Simple et déjà fiable ; l'optimisation viendra après la v1. |
| H8 | La règle « Never speak directly to the player » s'applique aux textes système (menus, HUD, aides). Les PNJ parlent au canard, dans la fiction. | Sinon aucun dialogue n'est possible. |
| H9 | La langue par défaut suit le navigateur (`fr*` → français, sinon anglais). Elle se change dans le menu principal et le menu pause. | |
| H10 | Vérifications : `npm test`, `npx eslint`, `npx tsc --noEmit`, et **essai en jeu** avec le serveur de développement (`npm start`, rechargement à chaud) dans le navigateur. | Autorisé le 2026-12-22 ; remplace la règle « do not build or open the app in a browser » pour le rechargement à chaud. |
| H11 | Aucun son ni bruitage en v1. | Décidé le 2026-12-22. |
| H12 | Une petite **Cloche de Rappel** remplace la statue au centre de la place du village. | C'est le « dispositif » de l'histoire ; le canard réapparaît à côté. |

Aucun repère de direction à l'écran : le joueur se guide avec les routes et les indications des PNJ (« vers l'est »).

---

## 3. Contraintes du projet

Rappel des règles de `AGENTS.md` qui pèsent sur ce plan.

- **Frontières** : `gameplay/` ne dépend ni d'Angular, ni de Babylon, ni de `rendering/`, `runtime/`, `input/`. `rendering/` n'importe du gameplay que des types. `runtime/` n'importe que `gameplay/game`. Angular n'accède au jeu que par `GameRuntimeService`, qui n'importe que `game/runtime/`. ESLint le vérifie (`eslint.config.js`).
- **Nommage** : fichiers en kebab-case ; `.interface.ts` pour les fichiers de types seuls ; un fichier par classe, nommé d'après elle.
- **Angular 22** : composants autonomes, signaux, `input()`/`output()`, contrôle de flux natif, `@Service`, pas de `ngClass`/`ngStyle`, pas de `standalone: true` ni de `OnPush` explicite.
- **Modèles** : `.glb` low poly dans `public/3d/<catégorie>/`, une ligne par modèle dans `modelDefinitions` (`asset-catalog.ts`), origine au centre de la base, transformations appliquées, pas de maillage de collision.
- **Tests** : seulement s'ils portent sur le fonctionnement du jeu, jamais sur un détail d'implémentation.
- **Docs** : toute information utile va dans `docs/`.
- **Produit** : textes en anglais **et en français** (décision 2.1) ; ne jamais s'adresser au joueur.

**Vérification** : la règle « do not build or open the app in a browser » est levée pour le rechargement à chaud (H10) ; `AGENTS.md` est mis à jour au lot 0. Chaque lot se vérifie donc à trois niveaux :

- **Tests** : les règles de jeu sont en TypeScript pur, testables sous Node.
- **Modèles** : chaque modèle est rendu dans Blender avant l'export.
- **En jeu** : serveur de développement (`npm start`) ouvert dans le navigateur ; captures d'écran, console sans erreur, essai des nouveautés du lot. Les commandes de triche du panneau de debug (section 6.9) mènent droit au point à essayer.

Les valeurs d'équilibrage restent regroupées dans des fichiers de configuration. Jamais de `ng build` ni de modification de `dist/`.

---

## 4. État actuel du prototype

### 4.1 Ce qui existe

| Domaine | État | Fichiers clés |
|---|---|---|
| Monde | Bande de 16 000 × 3 200, chunks de 500. Village fixe à gauche `(7500, 0)`, 2 villes, 15 hameaux et camps, routes en courbes. | `gameplay/world/*`, `docs/gameplay/*` |
| Joueur | 40 PV (4 cœurs), 85 u/s, tir à la souris dans toutes les directions, 2 tirs/s, 10 dégâts, portée 250. | `player.ts`, `player-config.ts` |
| Ennemi | Un seul type, le blob. Patrouille dans un rayon de 500, poursuit à 300, tire à 200. | `enemies/*` |
| Projectiles | Trajectoire droite calculée depuis l'heure de création. Touchent tout personnage sauf le tireur. | `projectiles/*` |
| Rendu | Ennemis en instances d'un maillage fusionné ; joueur cloné avec squelette. Nuage de mort, flash rouge, barre de vie flottante. | `rendering/*` |
| UI | Menu principal, chargement, pause, Game Over, cœurs, vignette de dégâts, panneau de debug. | `src/app/features/*` |
| Tests | 17 fichiers sous `tests/`, exécutés par `node --test`. | `tests/*.test.mjs` |

### 4.2 Faits techniques à connaître

- **Axes** : la scène est droitière, la caméra regarde vers +z. À l'écran, la gauche est +x, la droite −x. Le gameplay monde utilise `(x, y)` au sol ; `y` devient `z` dans Babylon.
- **Angles** : une direction `d` vaut `(sin d, cos d)` en `(x, z)`. `directionFromAngle` (degrés, sens horaire à l'écran depuis le nord) sert à placer les objets du village.
- **Vitesses** : `stats.speed × 30` = unités par seconde, pour les ennemis et les projectiles. Convention gardée.
- **Cœurs** : 10 PV par cœur (`health-display.ts`), demi-cœur à 5 PV. Tous les dégâts ennemis sont des multiples de 5.
- **`player.glb`** : 20 093 triangles, 1 texture, squelette Mixamo de 25 os, animations `Idle` et `Running`. Le menu principal et des tests utilisent ces deux noms.
- **`blob.glb`** : 956 triangles, 3 matériaux, environ 20 unités de large en jeu, animations `Slime|Hop` et `Slime|Death` non utilisées (les instances ne peuvent pas jouer d'animation de nœud).
- **Tailles en jeu** : le canard fait 16 de large et 26 de haut ; les maisons 52 à 124 de large ; la caméra voit environ 700 × 340 unités de sol.
- **Ennemis morts** : `EnemySystem` garde chaque mort par chunk et par emplacement ; un chunk rechargé ne recrée pas un ennemi tué.
- **Types fantômes** : `goblin`, `skeleton`, `troll` existent dans `EnemyTypes` et `EnemyAsset` sans modèle. À supprimer.
- **Espace** : aujourd'hui, Espace tire. Il deviendra la roulade.
- **Game Over** : déduit de `health.current === 0` dans `GameRuntimeService`. À remplacer par un état de run explicite.

### 4.3 Écarts avec la cible

| Demande | Écart |
|---|---|
| Ne plus tirer derrière | Le tir ignore l'orientation du corps. |
| Pas de tir ami | Un projectile ennemi blesse les autres ennemis. |
| Ennemis qui ne se rentrent plus dedans | Aucune séparation entre ennemis. |
| Ennemis près de leur point d'apparition | Rayon de patrouille de 500 pour le blob. |
| Ennemis parfois immobiles | Pauses de 0,5 à 2 s seulement, entre deux marches. |
| Pas d'ennemi près du village | Zone interdite de 200 autour du joueur seulement ; les chunks voisins du village ont des blobs. |
| Lieux « nettoyés » | Le nombre d'ennemis d'un camp est tiré au sort (loi de Poisson), parfois 0. Aucun suivi. |
| Sauvegarde, monnaie, objets, PNJ, boss, roulade, traduction | Inexistants. |

---

## 5. Design du jeu

### 5.1 Contrôles

| Action | Clavier / souris |
|---|---|
| Se déplacer | `W A S D` ou flèches |
| Viser | Souris |
| Tirer | Clic gauche maintenu |
| Roulade | `Espace` |
| Interagir (parler, ouvrir) | `E` |
| Avancer un dialogue | `E`, `Espace`, `Entrée` ou clic |
| Pause | `Échap` |

`Espace` ne tire plus. La roulade et l'interaction se déclenchent à l'appui, pas au maintien.

### 5.2 Le joueur

#### Statistiques de base

| Statistique | Valeur | Note |
|---|---|---|
| Vie | 40 PV (4 cœurs) | Maximum absolu : 100 PV (10 cœurs) |
| Vitesse | 85 u/s | |
| Dégâts | 10 | |
| Cadence | 2 tirs/s | |
| Vitesse du projectile | 300 u/s (`10`) | |
| Portée | 250 | |
| Arc de tir | ±100° | |
| Rayon de touche | 6 | |

Les statistiques finales se calculent ainsi : base, puis améliorations permanentes, puis objets du run (section 7.4).

#### Orientation et arc de tir

- **En déplacement** : le corps regarde la direction du déplacement, comme aujourd'hui.
- **À l'arrêt** : le corps se tourne vers la visée, à 540°/s au plus.
- **Toujours** : la tête suit la visée, dans la limite de ±70° par rapport au corps.
- **En tirant** : le haut du corps et le fusil pivotent vers la visée, dans la limite de l'arc de tir.
- **Tir autorisé** si l'écart entre la visée et le corps est inférieur ou égal à l'arc (±100°). Sinon, aucun projectile ne part.

Retour visuel : la ligne de visée est rouge quand le tir est possible. Hors de l'arc, elle devient grise, courte, bloquée à la limite de l'arc, et le fusil reste pointé sur cette limite.

Effet voulu : fuir en tirant derrière soi est impossible. Il faut s'arrêter, tourner autour de l'ennemi ou esquiver.

#### Roulade

| Paramètre | Valeur |
|---|---|
| Distance | 110 unités |
| Durée | 0,32 s |
| Invulnérabilité | Les 0,25 premières secondes |
| Recharge | 1,1 s après la fin |
| Direction | Celle du déplacement ; à l'arrêt, celle du corps |

Pendant la roulade : pas de tir, direction verrouillée, le canard traverse les ennemis mais pas le décor. La roulade s'arrête contre un obstacle.

#### Vie, bouclier, invulnérabilité

- **Ordre des dégâts** : le bouclier absorbe d'abord, puis la vie.
- **Bouclier** : points bleus affichés après les cœurs, 10 points par icône. Deux sources :
  - *éclats de bouclier* (butin) : +10 points, non régénérés, 40 points au plus ;
  - *Noyau d'Égide* (objet) : +10 points de capacité régénérée par exemplaire. Après 5 s sans dégât, le bouclier remonte de 5 points toutes les 1,5 s jusqu'à cette capacité.
- **Invulnérabilité après un coup** : 0,7 s, le canard clignote. Évite de mourir dans un seul paquet de projectiles.
- **Soins** : demi-cœur (+5), cœur (+10). Un réceptacle de cœur ajoute 10 PV de vie maximale et les remplit.

### 5.3 Arme et projectiles

- **Fusil de départ** : un vieux fusil à plombs, crosse en bois, canon en fer, ficelles. Modèle séparé du canard (section 8.2), tenu à hauteur de hanche.
- **Départ du tir** : à la bouche du fusil, dans la direction de visée.
- **Animation de tir** : recul du fusil et du buste, éclair de bouche, en code (section 8.1). Elle suit la cadence, même très élevée.
- **Camps** : un projectile a un camp, `player` ou `enemy`. Il ne touche que le camp opposé. Les projectiles ennemis traversent les ennemis.
- **Touche** : test de cercles en gameplay (distance ≤ rayon du projectile + rayon de la cible). Plus de test de maillage Babylon pour les touches.
- **Décor** : inchangé, un rayon lancé à la création donne la distance de l'obstacle.
- **Zone sûre** : un projectile ennemi qui entre dans le village disparaît.
- **Apparence** : projectiles du joueur clairs et petits ; projectiles ennemis ronds et vifs, de la couleur de leur tireur. Un style par objet élémentaire (feu orange, poison vert, glace bleu clair).

### 5.4 Ennemis

#### Langage visuel

Trois règles, sans exception, pour que le joueur lise un ennemi d'un coup d'œil :

1. **La taille dit la résistance.** Plus c'est gros, plus il faut de tirs.
2. **La forme dit l'attaque.** Une pointe tire loin, des piquants tirent partout, des cornes chargent.
3. **La couleur dit la famille.** Un projectile a la couleur de son tireur.

Chaque attaque dangereuse est annoncée par un mouvement lisible (gonflement, tassement, tremblement) avant de partir.

#### Bestiaire

| Ennemi | Couleur | Silhouette | Taille | PV | Attaque | Danger |
|---|---|---|---|---|---|---|
| **Blob** | Vert | Goutte ronde | Moyenne | 30 | Un tir lent, droit | Faible |
| **Hopper** | Jaune | Petite goutte à deux oreilles pointues | Petite | 15 | Bondit sur le canard ; touche au contact | Faible seul, gênant en groupe |
| **Spitter** | Violet | Corps en poire, bouche en tube | Moyenne | 45 | Éventail de 3 tirs | Moyen |
| **Spiker** | Orange | Boule couverte de piquants | Moyenne | 70 | Anneau de 10 tirs dans toutes les directions | Moyen, zone à éviter |
| **Lancer** | Bleu | Haut et fin, une corne, un gros œil | Haute | 30 | Tir très rapide à longue portée, annoncé par une ligne | Fort mais fragile |
| **Brute** | Rouge sombre | Très gros, carapace, deux cornes | Très grande | 220 | Charge en ligne droite | Fort |
| **Élite** | Celle du type | Le type, 1,4 fois plus gros, avec une couronne | — | ×2,5 | Celle du type, +5 dégâts | Fort |
| **Roi Blob** | Vert sombre puis rouge | Blob géant couronné | Géante | 2 600 | Section 5.10 | Boss |

Les valeurs complètes (vitesses, portées, délais) sont dans l'[annexe B](#annexe-b--tables-déquilibrage).

#### Comportements d'attaque

| Type | Comportement |
|---|---|
| Blob (`shooter`) | S'approche à 70 % de sa portée, se décale sur le côté, tire quand il est aligné. |
| Hopper (`leaper`) | Avance par petits sauts rapides. À moins de 90 : se tasse 0,45 s, bondit de 110 unités dans la direction verrouillée, récupère 0,8 s. |
| Spitter (`fan`) | Garde 150 à 200 de distance. Gonfle 0,4 s, puis tire 3 projectiles à −15°, 0°, +15°. |
| Spiker (`ring`) | Presque immobile. Canard à moins de 220 : gonfle 0,7 s, puis tire 10 projectiles en anneau. L'anneau suivant est décalé d'un demi-pas. |
| Lancer (`sniper`) | Reste à plus de 250, recule si le canard approche à moins de 180. Vise 0,9 s avec une ligne rouge au sol, figée les 0,2 dernières secondes, puis tire. |
| Brute (`charger`) | S'approche. À moins de 220 avec vue dégagée : tremble 0,7 s, charge sur 280 unités à 260 u/s. Un obstacle l'étourdit 1,5 s. |

#### États communs

```
idle ⇄ wander → alert → engage → return → idle
```

- **`idle`** : immobile 3 à 7 s. État le plus fréquent hors combat.
- **`wander`** : marche vers un point à moins de `wanderRadius` (40 à 80 selon le type) de son point d'apparition, puis redevient `idle`. Après un `idle`, 40 % de chances de marcher, 60 % de rester immobile.
- **`alert`** : sursaute 0,4 s en se tournant vers le canard. Donne au joueur le temps de réagir.
- **`engage`** : comportement d'attaque du type.
- **`return`** : rentre à son point d'apparition sans attaquer, puis récupère toute sa vie.

**Entrée en combat** : le canard est vu (dans `detectionRange`, vue dégagée), ou très proche (60 % de `detectionRange`, même sans vue), ou l'ennemi est blessé, ou un allié du même groupe entre en combat à moins de 150.

**Sortie du combat** : le canard est mort, ou dans la zone sûre, ou l'ennemi est à plus de `leashDistance` (500) de son point d'apparition, ou le canard est resté 4 s à plus de 1,8 × `detectionRange`.

#### Règles de groupe

- **Pas de tir ami** : garanti par les camps de projectiles. En plus, un ennemi dont la ligne de tir est coupée par un allié ne tire pas et se décale (comportement existant, conservé).
- **Séparation** : chaque ennemi s'écarte de ses voisins à moins de la somme de leurs rayons plus 6 unités. La poussée s'ajoute à sa direction de déplacement. Calcul en gameplay, dans `EnemySystem`.
- **Encerclement** : chaque ennemi en combat vise un angle différent autour du canard, pour ne pas faire la queue.
- **Zone sûre** : aucun ennemi n'apparaît à moins de 900 du centre du village, et aucun n'approche à moins de 420 (rayon du village + 200). Un ennemi en poursuite qui atteint cette limite passe en `return`.

#### Effets d'état subis par les ennemis

| Effet | Règle |
|---|---|
| Brûlure | 4 dégâts/s pendant 3 s par charge, 3 charges au plus. Un nouveau coup remet la durée à 3 s. |
| Poison | 2 dégâts/s pendant 6 s par charge, 5 charges au plus. À la mort, 1 charge passe aux ennemis à moins de 50. |
| Froid | −35 % de vitesse et de cadence pendant 2,5 s. Au 4ᵉ coup pendant l'effet : gelé 1,2 s, puis insensible au gel 4 s. |

Le Roi Blob subit les dégâts dans le temps à moitié, le froid à −15 %, et ne gèle jamais.

Retour visuel : teinte de l'ennemi (orange, vert, bleu clair) par le tampon d'instance du flash de dégâts, étendu à une couleur.

### 5.5 Le monde

#### Village de départ

- **Rayon** : 180 → **220**. Les maisons passent du cercle de rayon 115–125 au cercle 160–170.
- **Bâtiments** : 6 maisons et la tour de guet (une maison de plus qu'aujourd'hui). Sorties inchangées : est (angle 100) et sud (angle 175).
- **Centre** : la statue disparaît. La Cloche de Rappel, petite, la remplace.
- **Point d'apparition** : 100 au sud du centre, face à la place, comme aujourd'hui.
- **PNJ**, chacun à un poste fixe, tourné vers la place :

| PNJ | Poste | Décor |
|---|---|---|
| Barnaby, maire | Sud de la place, à 45 du centre, face au point d'apparition | À côté de la Cloche de Rappel |
| Ozric, sorcier | Ouest de la place | Chaudron |
| Berta, armurière | Est de la place, près de la sortie vers le monde | Enclume |
| Fred, astrologue | Au pied de la tour de guet | Télescope |
| Pip, villageois | Entre deux maisons au nord-est | — |
| Rusty, villageois | Près de la sortie sud | — |

Disposition exacte (angles et rayons de `aroundPlaza` ; angle en degrés, sens horaire à l'écran depuis le nord) :

| Élément | Angle | Rayon | Largeur sur le cercle |
|---|---|---|---|
| Grande maison (mairie) | 0 | 165 | 124 (±21°) |
| Maison étroite | 40 | 165 | 52 (±9°) |
| Petite maison | 68 | 165 | 71 (±12°) |
| Petite maison | 138 | 165 | 71 (±12°) |
| Petite maison | −45 | 165 | 71 (±12°) |
| Maison étroite | −90 | 165 | 52 (±9°) |
| Tour de guet | −135 | 170 | 59 (±10°) |
| Cloche de Rappel | — | 0 | Centre de la place |
| Barnaby | 180 | 45 | |
| Chaudron | −75 | 95 | |
| Ozric | −65 | 95 | |
| Enclume | 70 | 105 | |
| Berta | 60 | 105 | |
| Télescope | −130 | 120 | |
| Fred | −120 | 115 | |
| Pip | 22 | 125 | |
| Rusty | 160 | 120 | |

Les largeurs viennent des modèles actuels à leur échelle du catalogue. Les deux routes occupent les angles 90–110 et 165–185 ; chaque bâtiment garde au moins 8° d'écart avec elles et avec ses voisins. La maison la plus profonde (94) s'arrête à 212 du centre, dans le sol du village (220). Un test de génération vérifie qu'aucun bâtiment ni PNJ ne touche une route.

#### Zone sûre

Le village est un abri : pas d'apparition d'ennemi à moins de 900, pas d'ennemi à moins de 420, projectiles ennemis détruits à l'entrée. `spawnMinDistanceFromPlayerSpawn` est remplacé par `hub.safeRadius`.

#### Régions

La difficulté monte avec la distance au village. La progression `p` vaut 0 au village et 1 au repaire.

| Région | Progression | Position x | Ennemis | PV des ennemis |
|---|---|---|---|---|
| 1 — Lisière | p < 0,30 | x > 3 000 | Blob, Hopper | ×1 |
| 2 — Bois profonds | 0,30 ≤ p < 0,65 | −2 250 < x ≤ 3 000 | + Spitter, Lancer, Spiker | ×1,4 |
| 3 — Terres gâtées | p ≥ 0,65 | x ≤ −2 250 | + Brute, élites | ×1,9 |

Les dégâts ne changent pas d'une région à l'autre (les cœurs sont discrets). En région 3, les projectiles ennemis vont 15 % plus vite.

#### Lieux

| Lieu | Nombre | Ennemis | Récompense |
|---|---|---|---|
| Hameau paisible | ~3 | Aucun | Coffre en bois, déjà là |
| Hameau occupé | ~3 | Rencontre fixe, selon la région | Coffre en fer quand le hameau est nettoyé |
| Camp | ~9 | Rencontre fixe, selon la région | Coffre en fer quand le camp est nettoyé |
| Ville | 2 | Grande rencontre, avec une élite | Coffre en or quand la ville est nettoyée |
| Repaire | 1 | Roi Blob | Coffre du boss, fin du niveau |

Réglages :

- `sites.hamletChance` passe de 0,4 à **0,3**, pour environ 9 camps et 6 hameaux.
- Nouveau `sites.occupiedHamletChance` : **0,5**. Chaque hameau est paisible ou occupé, par tirage sur la graine.
- Garde-fou : dès qu'il y a 2 hameaux, au moins un est paisible et au moins un est occupé.
- Le hameau le plus proche du village sur chaque route principale est toujours paisible : la première halte d'un run est sûre.

Un hameau occupé garde ses maisons. Rien ne le signale de loin : on le découvre en arrivant, aux blobs entre les maisons. Un hameau paisible reste un abri relatif : aucun ennemi n'y apparaît, mais ce n'est pas une zone sûre comme le village.

#### Rencontres

Une rencontre est la liste fixe des ennemis d'un lieu, tirée de la graine : pas de loi de Poisson dans les camps ni les villes. Un lieu est **nettoyé** quand tous ses ennemis sont morts.

| Lieu | Région 1 | Région 2 | Région 3 |
|---|---|---|---|
| Camp | 4 à 5 ennemis | 6 à 7 | 7 à 9, 30 % de chances d'une élite |
| Hameau occupé | 4 à 5 ennemis | 6 à 7 | 7 à 9, 30 % de chances d'une élite |
| Ville | — | 12 à 14, 1 élite | 14 à 16, 1 élite, 2 Brutes |

Trois modèles de rencontre par région, tirés au sort, pour que les camps et les hameaux occupés ne se ressemblent pas :

| Région | Modèles |
|---|---|
| 1 | *Patrouille* : 3 Blobs, 1–2 Hoppers · *Nid* : 5 Hoppers · *Garde* : 4 Blobs |
| 2 | *Batterie* : 1 Spiker, 2 Lancers, 2 Blobs · *Nid* : 5 Hoppers, 1 Spitter · *Avant-poste* : 2 Spitters, 2 Blobs, 2 Hoppers |
| 3 | *Forteresse* : 1 Brute, 2 Spitters, 3 Blobs · *Batterie lourde* : 2 Spikers, 2 Lancers, 2 Hoppers · *Meute* : 1 Brute, 6 Hoppers |

Placement : dans un camp, à moins de 50 du centre, à 18 au moins les uns des autres. Dans un hameau occupé, à moins de 65 du centre, à l'intérieur du cercle des maisons. Dans une ville, au hasard dans le chunk, comme aujourd'hui.

Un emplacement qui ne trouve aucune place libre est retiré de la rencontre : il ne bloque jamais le nettoyage.

**Forêt** : des ennemis isolés, par loi de Poisson comme aujourd'hui, hors des chunks de lieu et hors de la zone sûre.

| Région | Ennemis par chunk (moyenne) | Tirage |
|---|---|---|
| 1 | 0,35 | Blob 70 %, groupe de 3 Hoppers 30 % |
| 2 | 0,5 | Blob 40 %, Hoppers 25 %, Spitter 20 %, Lancer 15 % |
| 3 | 0,7 | Spitter 30 %, Hoppers 25 %, Lancer 20 %, Spiker 15 %, Brute 10 % |

#### Repaire du boss

- **Position** : `(−7500, 0)`, le miroir du village, à l'extrémité droite.
- **Forme** : clairière de rayon 220, sol sombre, cercle de rochers pointus, ouverte à l'ouest (vers le village).
- **Zone** : nouveau `ZoneType.lair`. Aucun ennemi de forêt à moins de 600.
- **Routes** : une route part de chaque ville et rejoint l'entrée du repaire. Le joueur qui suit une route principale jusqu'au bout trouve le boss.
- **Villes** : elles restent à 1 750 au moins du repaire (`towns.minX`), donc entre x = −5 500 et x = 2 000.
- **Lieux** : aucun hameau ni camp à moins de 1 100 du repaire ; aucune fourche à moins de 800.

### 5.6 Butin

#### Sur les ennemis

| Ennemi | Cristaux |
|---|---|
| Hopper, Blob | 1 |
| Spitter, Spiker, Lancer | 2 |
| Brute | 5 |
| Élite | ×3, plus un cœur ou un éclat de bouclier garanti |

Cœurs : 8 % de chances d'un demi-cœur et 3 % d'un cœur par ennemi. Ces chances doublent quand le canard a 1 cœur ou moins. La statistique Fortune les augmente.

#### Ramassage

- Les objets tombent au sol, sautillent et tournent.
- À moins de 60 du canard, les cristaux volent vers lui. Tout est ramassé à moins de 20.
- Un cœur n'est pas ramassé si la vie est pleine.
- Un objet au sol disparaît quand son chunk est déchargé.

#### Coffres

Un coffre s'ouvre avec `E` ou en marchant dessus. Son contenu jaillit autour de lui.

| Coffre | Où | Contenu |
|---|---|---|
| Bois | Hameau paisible | 5 à 10 cristaux, plus un tirage : cœur 60 %, éclat de bouclier 25 %, 15 cristaux de plus 15 % |
| Fer | Camp ou hameau occupé nettoyé | 8 à 15 cristaux, plus un tirage : **objet puissant 40 %**, réceptacle de cœur 20 %, 2 éclats de bouclier 15 %, 2 cœurs 15 %, 20 à 30 cristaux 10 % |
| Or | Ville nettoyée | 25 à 40 cristaux, **un objet à choisir parmi 3**, réceptacle de cœur 35 % |
| Boss | Roi Blob vaincu | 150 cristaux, fin du niveau |

Garde-fous :

- Le premier coffre en fer d'un run contient toujours un objet.
- Après 2 coffres en fer sans objet, le suivant en contient un.
- À 10 cœurs de vie maximale, un réceptacle devient 2 cœurs.

Un objet trouvé ouvre un panneau (section 6.5) et met le jeu en pause : le joueur lit ce qu'il gagne.

### 5.7 Objets puissants

Valables pour le run. La plupart se cumulent. La rareté fixe la fréquence.

| Rareté | Couleur | Coffre en fer | Coffre en or | Armurier |
|---|---|---|---|---|
| Commun | Blanc | 60 % | 25 % | 100 % |
| Rare | Bleu | 33 % | 55 % | — |
| Épique | Violet | 7 % | 20 % | — |

| Objet | Rareté | Effet | Cumul max |
|---|---|---|---|
| **Heavy Slugs** | Commun | +3 dégâts | 5 |
| **Oiled Bolt** | Commun | +20 % de cadence | 5 |
| **Long Barrel** | Commun | +25 % de portée, +20 % de vitesse de projectile | 3 |
| **Hollow Points** | Commun | 12 % de chances de coup critique (×2 dégâts) | 4 |
| **Light Stock** | Commun | +8 % de vitesse, −12 % de recharge de roulade | 3 |
| **Lucky Clover** | Commun | +25 % de cristaux, chances de cœur ×1,5 | 3 |
| **Twin Barrel** | Rare | +1 projectile par tir | 3 |
| **Piercing Rounds** | Rare | Le projectile traverse 1 ennemi de plus | 3 |
| **Ember Rounds** | Rare | Les tirs enflamment (brûlure, 1 charge) | 3 |
| **Venom Rounds** | Rare | Les tirs empoisonnent (poison, 1 charge) | 3 |
| **Frost Rounds** | Rare | Les tirs refroidissent (froid, puis gel) | 2 |
| **Ricochet** | Rare | Le projectile rebondit vers l'ennemi le plus proche à moins de 120, à 70 % des dégâts | 2 |
| **Swivel Harness** | Rare | Arc de tir +40° de chaque côté | 2 |
| **Vampire Beak** | Rare | Un demi-cœur tous les 20 ennemis vaincus | 2 |
| **Explosive Tips** | Épique | À l'impact, 50 % des dégâts dans un rayon de 35 | 2 |
| **Homing Feathers** | Épique | Les projectiles tournent vers l'ennemi proche, 60°/s | 2 |
| **Aegis Core** | Épique | +1 point de bouclier (10) qui se régénère | 3 |
| **Overclock** | Épique | +50 % de cadence, −15 % de dégâts | 2 |

Règles de calcul :

- **Dégâts** = (10 + bonus fixes) × multiplicateurs.
- **Plusieurs projectiles** : éventail de 8° entre projectiles. Dégâts par projectile : ×1, ×0,7, ×0,55, ×0,45 pour 1, 2, 3, 4 projectiles. Le total monte, de moins en moins vite.
- **Swivel Harness** ×2 : arc de ±180°, le canard tire partout. C'est le seul moyen de lever la règle de l'arc.
- Un objet déjà au maximum n'est plus proposé.

Chaque objet a un nom, une description courte et une icône, dans les deux langues.

### 5.8 Progression permanente

#### Cristaux

- Ramassés dans le monde, acquis tout de suite, sauvegardés tout de suite.
- Revenu estimé : 60 à 150 par run raté en début de partie, environ 500 pour un run complet gagné.

#### Ozric, le sorcier

Six pistes d'amélioration. Chaque niveau coûte peu et donne très peu ; le joueur achète souvent.

| Piste | Par niveau | Niveau max | Total au max |
|---|---|---|---|
| **Vitality** | +0,5 PV, appliqué par paliers : **+½ cœur tous les 10 niveaux** | 80 | +4 cœurs |
| **Power** | +1 % de dégâts | 50 | +50 % |
| **Haste** | +0,5 % de vitesse | 40 | +20 % |
| **Rapid Fire** | +0,75 % de cadence | 40 | +30 % |
| **Agility** | −0,5 % de recharge de roulade | 40 | −20 % |
| **Fortune** | +1 % de cristaux, +0,5 % de chances de cœur | 50 | +50 %, +25 % |

**Coût** du niveau `n` vers `n + 1` : `4 + 2n` cristaux. Le premier niveau coûte 4, le dixième 22, le quarantième 82.

Ordres de grandeur : une piste de 40 niveaux coûte 1 720 cristaux ; tout acheter demande environ 17 000 cristaux, soit 35 à 70 runs.

La ligne Vitality montre 10 petits points : la progression vers le prochain demi-cœur.

#### Berta, l'armurière

- Une fois par run, elle propose **3 objets communs** tirés de la graine du run.
- Le joueur en achète **un au plus**, pour **30 cristaux**.
- L'offre ne change pas pendant le run. Après l'achat, elle n'a plus que son dialogue.

### 5.9 PNJ et dialogues

- **Approche** : à moins de 35 d'un PNJ, celui-ci se tourne vers le canard et une invite apparaît (`E — Talk`).
- **Dialogue** : une boîte en bas de l'écran, avec le nom, la fonction et le texte, page par page. Le canard ne parle jamais.
- **Pendant le dialogue** : les commandes du canard sont suspendues, le monde continue (le village est sûr).
- **Noms affichés** : au-dessus de chaque PNJ, son nom, et en dessous sa fonction (« Fred », « Astrologer »).

| PNJ | Animal | Tenue | Fonction | Dialogue |
|---|---|---|---|---|
| **Barnaby** | Bouc, barbiche | Haut-de-forme, écharpe de maire | Maire | Introduction au premier lancement ; ensuite, rappel de l'objectif et réactions (jour n, boss vaincu) |
| **Ozric** | Grenouille | Robe bleu nuit, chapeau pointu, bâton | Sorcier | Une phrase, puis la boutique d'améliorations |
| **Berta** | Ourse | Tablier de cuir, marteau | Armurière | Une phrase, puis l'offre du jour |
| **Fred** | Porc | Robe violette étoilée, lunettes rondes | Astrologue | Théories cosmiques fausses ; « J'aime le Saindoux ! » |
| **Pip** | Lapin | Salopette | Villageois | Conseils sur les ennemis |
| **Rusty** | Renard | Gilet, casquette | Villageois | Conseils sur le monde et le butin |

**Introduction du maire** : au tout premier lancement, le dialogue démarre seul 1,5 s après le chargement. Il est marqué comme vu dans la sauvegarde. Barnaby peut le répéter sur demande.

**Fred** : à chaque conversation, une théorie au hasard (sans répéter la précédente), puis une chance sur deux de conclure par « J'aime le Saindoux ! ». La première conversation la contient toujours.

Tous les textes sont dans l'[annexe A](#annexe-a--textes-des-dialogues).

### 5.10 Boss : le Roi Blob

#### Mise en place

- Il dort au centre du repaire. Le combat démarre quand le canard passe à moins de 180 du centre.
- Un mur de gelée ferme alors l'arène (rayon 205). On n'en sort que vainqueur ou mort.
- Une barre de vie avec son nom s'affiche en haut de l'écran.
- **2 600 PV**, rayon de touche 38, contact : 10 dégâts.

Avec les statistiques de base (20 dégâts/s, tir possible environ 60 % du temps), le combat durerait plus de 3 minutes sous un feu dense avec 8 demi-cœurs de marge : c'est le verrou voulu. Avec 5 objets, il dure environ 75 s.

#### Attaques

| Attaque | Annonce | Effet |
|---|---|---|
| **Ring** | Gonfle 0,6 s | 3 anneaux de 16 projectiles, à 0,6 s d'écart, décalés d'un demi-pas |
| **Fan** | Se penche vers le canard 0,5 s | 3 salves de 5 projectiles en éventail de 50° |
| **Slam** | Saute ; un cercle rouge marque le point de chute pendant 1 s | Onde de 24 projectiles lents, 10 dégâts au contact |
| **Spiral** | Tourne sur lui-même 0,5 s | Bras tournants à 140°/s pendant 4 s, un projectile toutes les 0,08 s par bras |
| **Summon** | Tremble 0,8 s | 4 Hoppers ou Blobs ; 6 serviteurs vivants au plus |
| **Rain** | 10 cercles rouges au sol autour du canard, sur 3 s | Une goutte tombe dans chaque cercle 0,9 s après son apparition |

Projectiles du boss : 110 à 160 u/s, 5 dégâts. Lents et nombreux : l'esquive est une affaire de placement et de roulade.

#### Phases

| Phase | Vie | Attaques | Pause entre attaques | Apparence |
|---|---|---|---|---|
| 1 | 100 → 66 % | Ring, Fan, Slam | 1,2 s | Vert sombre |
| 2 | 66 → 33 % | + Spiral (2 bras), Summon | 0,9 s | Vert-jaune, palpite |
| 3 | 33 → 0 % | + Rain, Spiral (4 bras, sens alterné), Slam ×3 | 0,7 s | Rouge, palpite vite |

- Chaque changement de phase : 1 s d'arrêt, le boss rugit et change de couleur, les projectiles en vol disparaissent.
- Une attaque n'est jamais tirée deux fois de suite.
- **Colère** : après 150 s de combat, les pauses baissent de 30 %.
- Les serviteurs laissent un cœur 15 % du temps.

#### Fin

Le boss éclate en gouttes, le mur tombe, le coffre du boss apparaît. L'ouvrir affiche l'écran de victoire.

### 5.11 Déroulé d'un run

```
Menu principal
   └─ Play ──► Chargement ──► Village (jour n)
                                 │  1er lancement : introduction du maire
                                 ▼
                              Exploration ◄──────────┐
                                 │                   │ retour au village possible
                                 ├─ camp / ville ────┘ à tout moment
                                 ▼
                              Repaire ──► Roi Blob
                                 │
              mort ◄─────────────┴─────────────► victoire
                │                                    │
        Écran « fin de journée »            Écran « niveau terminé »
                └──────────────► jour n + 1 ◄────────┘
                       (nouvelle graine, objets perdus,
                        cristaux et améliorations gardés)
```

- **Journée** : un compteur de jours, sauvegardé, monte à chaque mort, victoire ou abandon.
- **Mort** : nuage de mort (clair, pas violet), 1,2 s, puis l'écran de fin de journée.
- **Écrans de fin** : durée, ennemis vaincus, lieux nettoyés, cristaux gagnés, objets portés. Un bouton : retour au village.
- **Après une victoire** : le niveau 1 se rejoue ; le maire et le menu principal en gardent la trace.

---

## 6. Interface

Toute l'interface est en Angular, dans `src/app/features/`. Les icônes sont des SVG en pixels, comme `HeartComponent`.

### 6.1 Modes d'interface

Un seul signal décrit ce que l'écran montre :

| Mode | Simulation | Commandes du canard | Affichage |
|---|---|---|---|
| `playing` | Active | Actives | HUD |
| `dialogue` | Active | Suspendues | HUD, boîte de dialogue |
| `shop` | Active | Suspendues | Boutique du sorcier ou de l'armurière |
| `item` | **En pause** | Suspendues | Panneau d'objet |
| `paused` | **En pause** | Suspendues | Menu pause |
| `run-over` | Active (décor) | Suspendues | Écran de fin (mort ou victoire) |

`GameRuntimeService.isGameOver` (déduit de la vie) disparaît au profit de ce mode.

### 6.2 HUD

| Élément | Position | Contenu |
|---|---|---|
| Vie | Haut gauche | Cœurs (pleins, demis, vides), puis icônes de bouclier bleues |
| Roulade | Sous la vie | Petite jauge qui se remplit pendant la recharge |
| Cristaux | Haut droite | Icône et total |
| Objets | Bas gauche | Icônes des objets du run, avec le nombre d'exemplaires |
| Invite | Bas centre | `E — Talk`, `E — Open` |
| Boss | Haut centre | Nom et barre de vie, pendant le combat |
| Annonces | Centre haut, 2,5 s | « Camp cleared », « Hamlet cleared », nom et effet d'un objet obtenu |
| Aide des commandes | Bas droite | Liste des touches, jusqu'à ce que le canard ait bougé, tiré et roulé une fois |

Aucun texte ne s'adresse au joueur : des étiquettes (`Roll — Space`), jamais des phrases (`Press Space to roll`).

### 6.3 Boîte de dialogue

- En bas de l'écran, large, police `StayPixel`.
- En-tête : nom du PNJ, et sa fonction en plus petit.
- Le texte s'écrit lettre par lettre ; une touche l'affiche en entier, la suivante passe à la page d'après.
- Indicateur de page suivante ; `Échap` ferme.

### 6.4 Boutiques

**Sorcier** : une ligne par piste : icône, nom, niveau, effet actuel → effet suivant, coût, bouton d'achat. Le solde de cristaux reste visible. Un bouton est désactivé si le solde est insuffisant ou le niveau maximal atteint. Maintenir le bouton répète l'achat.

**Armurière** : 3 cartes (icône, nom, effet, prix). Acheter une carte ferme l'offre. Si un objet a déjà été acheté ce jour-là, les cartes sont remplacées par une phrase.

### 6.5 Panneau d'objet

- **Objet seul** (coffre en fer) : icône, nom, rareté, effet, bouton `Take`.
- **Choix** (coffre en or) : 3 cartes, une seule à prendre.
- Le jeu est en pause pendant la lecture.

### 6.6 Menu pause

`Resume`, `Abandon run` (avec confirmation), `Main Menu`, choix de la langue, rappel des touches, liste des objets du run avec leur description. Le bouton `Replay` disparaît.

### 6.7 Écrans de fin

Un composant, deux variantes : fin de journée (mort) et niveau terminé (victoire). Titre, résumé du run, bouton de retour au village, bouton du menu principal.

### 6.8 Menu principal

`Play`, choix de la langue, `Reset progress` (avec confirmation), et, s'il existe une sauvegarde : jour en cours, cristaux, mention du boss vaincu.

### 6.9 Panneau de debug

Commandes ajoutées pour tester vite : invincibilité, +100 cristaux, objet au hasard, objet au choix, téléportation au camp le plus proche, à la ville la plus proche et au repaire, tuer les ennemis proches, effacer la sauvegarde.

### 6.10 Traduction

- **Service** : `TranslationService` (`src/app/core/i18n/`), un signal `language`, une méthode `t(key, params?)`.
- **Dictionnaires** : `translations/en.ts` (référence) et `translations/fr.ts`. `fr` est typé d'après `en` : une clé manquante est une erreur de compilation.
- **Dans les gabarits** : `{{ i18n.t('hud.crystals') }}`. La lecture du signal rend le texte réactif au changement de langue.
- **Jeu** : `src/game/` ne contient aucun texte affiché. Il envoie des identifiants (`npc: 'fred'`, `item: 'ember-rounds'`) ; Angular choisit le texte.
- **Noms des PNJ dans le monde** : des étiquettes HTML placées par-dessus le canevas (section 7.7), donc traduites comme le reste.
- **`<html lang>`** suit la langue choisie.
- `AGENTS.md`, section *Language*, devient : jeu disponible en anglais et en français ; l'anglais est la référence ; tout texte affiché passe par le service de traduction.

---

## 7. Architecture technique

### 7.1 Vue d'ensemble

```
Angular (src/app)                      Jeu (src/game)
─────────────────                      ──────────────
SaveService ──profil──┐
TranslationService    │
GameRuntimeService ◄──┼── observables ◄── runtime/game-observables
        │             │                        ▲
        └── commandes ┴──► GameRuntime ──► Game (gameplay)
                                             │  interfaces
                                             ▼
                                        GamePresentation (rendering)
```

- **Le gameplay décide tout** : règles, états, tirages. Il produit des données simples.
- **Le rendu exécute** : il implémente les interfaces de corps et de vue.
- **Le runtime relaie** : il publie les données vers Angular et transmet les commandes de l'interface au jeu.
- **Angular affiche, traduit et sauvegarde.**

### 7.2 Nouveaux dossiers et fichiers

**`src/game/gameplay/`**

| Fichier | Rôle |
|---|---|
| `combat/faction.interface.ts` | `Faction = 'player' \| 'enemy'` |
| `combat/hit-test.ts` | Test de cercles projectile–personnage |
| `combat/status-effects.ts` | Brûlure, poison, froid : charges, durées, dégâts par tic |
| `player/player-stats.ts` | Calcul des statistiques finales |
| `player/player-stats.interface.ts` | `PlayerStats` |
| `player/fire-arc.ts` | Écart visée–corps, autorisation de tir, angle bloqué |
| `player/roll.ts` | État de la roulade : durée, invulnérabilité, recharge |
| `player/shield.ts` | Bouclier : absorption, régénération |
| `enemies/enemy-brain.ts` | États `idle`, `wander`, `alert`, `engage`, `return` (remplace `enemy-movement.ts` et `enemy-combat.ts`) |
| `enemies/behaviors/*.ts` | Un fichier par comportement : `shooter`, `leaper`, `fan`, `ring`, `sniper`, `charger` |
| `enemies/enemy-separation.ts` | Poussée entre voisins, angles d'encerclement |
| `enemies/enemy-types.ts` | Les 6 types et leurs valeurs (réécrit) |
| `enemies/boss/boss.ts`, `boss-patterns.ts`, `boss-config.ts` | Roi Blob : phases, choix et déroulé des attaques |
| `world/regions.ts` | Progression et région d'une position |
| `world/encounters.ts` | Modèles de rencontre par lieu et par région |
| `world/encounter-system.ts` | Suivi des lieux : ennemis restants, nettoyé, coffre |
| `world/safe-zone.ts` | Règles de la zone sûre |
| `loot/pickup.ts`, `pickup-system.ts` | Objets au sol : aimant, ramassage, durée de vie |
| `loot/loot-tables.ts` | Butin des ennemis et des coffres, garde-fous |
| `loot/chest.ts` | Coffre : type, état, ouverture |
| `items/item-definitions.ts` | Les 18 objets : rareté, cumul, effets |
| `items/inventory.ts` | Objets du run |
| `progression/upgrade-definitions.ts` | Les 6 pistes : effet par niveau, maximum, coût |
| `progression/player-profile.interface.ts` | Données sauvegardées |
| `progression/armory-offer.ts` | Les 3 objets du jour |
| `npcs/npc-definitions.ts` | Les 6 PNJ : poste, orientation, service |
| `npcs/npc-system.ts` | Proximité, interaction, choix du dialogue |
| `run/run-state.ts` | État du run : en cours, mort, victoire, statistiques |
| `ui/ui-snapshot.interface.ts` | Données publiées pour le HUD |
| `ui/ui-command.interface.ts` | Commandes venues de l'interface |

**`src/game/rendering/`**

| Fichier | Rôle |
|---|---|
| `characters/player-rig.ts` | Rotation du buste et de la tête, recul, attache du fusil |
| `characters/enemy-view.ts` | Collisionneur stable, visuel animé en code |
| `characters/enemy-animator.ts` | Saut, gonflement, tassement, tremblement |
| `characters/npc-view.ts` | PNJ : modèle, animation `Idle`, rotation vers le canard |
| `characters/boss-view.ts` | Roi Blob : saut, couleur de phase, mur de l'arène |
| `effects/telegraph-view.ts` | Lignes et cercles d'annonce au sol |
| `effects/muzzle-flash.ts` | Éclair de bouche |
| `loot/pickup-view.ts`, `chest-view.ts` | Objets au sol et coffres |
| `ui/world-anchors.ts` | Projection à l'écran des points d'ancrage des étiquettes |

**`src/app/`**

| Dossier | Contenu |
|---|---|
| `core/i18n/` | `translation.service.ts`, `translations/en.ts`, `translations/fr.ts` |
| `core/save/` | `save.service.ts` |
| `features/gameplay/hud/` | `crystal-counter`, `item-bar`, `roll-gauge`, `boss-bar`, `interaction-prompt`, `announcement`, `controls-hint` |
| `features/gameplay/dialogue/` | `dialogue-box` |
| `features/gameplay/shops/` | `upgrade-shop`, `armory` |
| `features/gameplay/item-panel/` | `item-panel` |
| `features/gameplay/run-summary/` | `run-summary` |
| `features/gameplay/world-labels/` | `world-labels` |
| `shared/icon/` | `icon.component.ts`, tracés SVG des icônes |

`health-bar` est étendu (réceptacles, bouclier). `game-menu` ne garde que la pause.

### 7.3 Refontes de l'existant

| Fichier | Changement |
|---|---|
| `characters/character.ts`, `character-state.ts` | Statistiques lues par un accesseur (elles changent en cours de run), camp, rayon de touche, soin, vie maximale variable. |
| `player/player.ts` | Arc de tir, roulade, bouclier, invulnérabilité, interaction, application des statistiques. |
| `projectiles/*` | Camp ; trajectoire intégrée image par image (nécessaire au guidage et au rebond) ; perforation, rebond, explosion, effets d'état ; plafond de 300 projectiles. |
| `enemies/enemy.ts`, `enemy-system.ts` | Cerveau à états, séparation, notification des morts, groupes de rencontre. |
| `world/world.ts` | Apparitions par rencontre dans les lieux, par région en forêt, zone sûre. |
| `world/road-network.ts`, `world-config.ts`, `biomes.ts`, `world-types.ts` | Village agrandi, repaire, routes du repaire, `towns.minX`, hameaux paisibles ou occupés. |
| `game.ts`, `game-view.interface.ts` | Nouveaux systèmes ; création des PNJ, objets au sol, coffres, annonces, boss. |
| `input/player-inputs.ts` | `Espace` = roulade, `E` = interaction, appuis ponctuels, suspension des commandes. |
| `runtime/game-runtime.ts`, `game-observables.ts` | Profil et textes au démarrage, publication du HUD et des événements, commandes. |
| `rendering/characters/player-view.ts` | Nouveau modèle, fusil, buste, roulade, ligne de visée bloquée. |
| `rendering/game-presentation.ts`, `assets/*` | Nouvelles catégories de modèles (`weapon`, `npc`, `pickup`), styles de projectile. |
| `rendering/camera/world-view.ts` | La caméra suit le canard à chaque image (roulade, recul), plus seulement quand une touche de déplacement est enfoncée. |
| `app/features/gameplay/*`, `main-menu` | Modes d'interface, nouveaux composants, traduction. |

### 7.4 Statistiques du joueur

```
PlayerStats = base (player-config)
            ⊕ améliorations permanentes (profil)
            ⊕ objets du run (inventaire)
```

- Une fonction pure, `computePlayerStats(base, upgrades, items)`.
- Recalculée à chaque achat et à chaque objet obtenu.
- Ordre : bonus fixes, puis multiplicateurs, puis plafonds (vie ≤ 100, arc ≤ 180°, recharge de roulade ≥ 0,4 s, cadence ≤ 10 tirs/s).

### 7.5 Contrat entre le jeu et l'interface

**Du jeu vers Angular** (`game-observables.ts`, publiés seulement s'ils changent) :

| Flux | Contenu |
|---|---|
| `hud$` | Vie, vie max, bouclier, cristaux, recharge de roulade, objets du run, boss (identifiant, ratio de vie) ou rien, invite ou rien |
| `runState$` | `playing`, `dead`, `victory`, et le résumé du run |
| `interaction$` | Dialogue à ouvrir : PNJ, identifiant du dialogue, service éventuel ; offre de l'armurière ; objet(s) proposé(s) |
| `gameEvent$` | Événements ponctuels : objet obtenu, lieu nettoyé, coffre ouvert, boss vaincu |
| `profile$` | Profil à sauvegarder, à chaque changement |
| `worldAnchors$` | Position à l'écran des étiquettes de PNJ visibles |

**D'Angular vers le jeu** (`GameRuntime.send(command)`) :

`endInteraction`, `purchaseUpgrade(id)`, `purchaseArmoryItem(index)`, `takeItem(index)`, `setInputSuspended(flag)`, et les commandes de debug.

**Au démarrage** : `GameRuntime.start(canvas, { profile })`.

Les règles restent dans le gameplay : c'est lui qui vérifie le prix, le niveau maximal et le solde. Angular n'affiche que ce que le jeu publie (prix, effet suivant, bouton possible ou non).

### 7.6 Sauvegarde

- **Où** : `localStorage`, clé `gen-game.save`, écrite par `SaveService` à chaque émission de `profile$`.
- **Portée** : la progression globale. Rien de l'intérieur d'un run.

```ts
interface PlayerProfile {
    version: 1;
    crystals: number;
    upgrades: Record<UpgradeId, number>;
    hasSeenIntro: boolean;
    day: number;
    victories: number;
    bestVictoryTimeMs: number | null;
    totalEnemiesDefeated: number;
}
```

- **Réglages** à part, clé `gen-game.settings` : langue.
- **Robustesse** : lecture validée champ par champ ; une sauvegarde illisible est ignorée et remplacée par un profil neuf ; le numéro de version permet les migrations.
- **Stockage indisponible** (navigation privée) : le jeu marche, sans sauvegarde, sans erreur.

### 7.7 Étiquettes dans le monde

Le nom et la fonction de chaque PNJ sont des éléments HTML posés sur le canevas.

- Le rendu projette à l'écran un point au-dessus de la tête de chaque PNJ visible et publie le résultat (`worldAnchors$`).
- `WorldLabelsComponent` déplace les éléments en écrivant leur `transform` directement, sans passer par la détection de changements.
- Six étiquettes au plus, seulement au village : coût négligeable.

### 7.8 Performance

- **Touches** : tests de cercles, et un projectile ne teste que le camp opposé. Un tir du boss teste 1 cible, pas 20.
- **Projectiles** : instances d'un maillage par style, plafond de 300, pas d'effet d'impact à l'expiration (seulement à la touche), systèmes de particules réutilisés.
- **Ennemis** : instances sans squelette, animées en code. La séparation est en O(n²) sur les ennemis actifs (30 au plus).
- **Modèles** : un matériau par modèle si possible, par couleurs de sommet (voir `docs/rendering/performance-analysis.md`, point 4).
- **PNJ** : 6 modèles à squelette, visibles seulement au village.
- **HUD** : publication dédoublonnée, jamais un signal mis à jour à chaque image sans changement.

---

## 8. Modèles 3D et animations

Tous les modèles sont créés avec le MCP Blender, selon les règles de `AGENTS.md` : low poly, couleurs plates, pas de grande texture, origine au centre de la base, transformations appliquées, export `.glb` des seuls objets du modèle. Chaque modèle est rendu en vignette (`render_thumbnail_to_path`) et contrôlé avant l'export.

### 8.1 Le canard

**Cible** : 2 500 à 3 500 triangles (20 093 aujourd'hui), sans texture, couleurs plates. « Low poly, pas trop » : silhouette douce, facettes visibles sans être anguleuses.

**Démarche** :

1. Importer `player.glb`, relever les proportions, les couleurs, la pose, les noms d'os et les animations.
2. Modeler un nouveau maillage low poly sur les mêmes proportions.
3. Le lier au **squelette Mixamo existant** (25 os), pour garder `Idle` et `Running`.
4. Corriger les bras dans `Idle` et `Running` : pose fixe de tenue du fusil à la hanche, main droite sur la poignée, main gauche sous le canon.
5. Créer l'animation `Roll` (0,32 s, sans boucle) : le corps se groupe, fait un tour, se redresse.
6. Exporter sans le fusil.

**Solution de repli** si le squelette Mixamo se prête mal au nouveau maillage : squelette simple refait (hanches, colonne ×3, cou, tête, bras ×3, jambes ×3), et animations `Idle`, `Running`, `Roll` refaites à la main. Les noms `Idle` et `Running` sont gardés dans tous les cas.

**En code** (`player-rig.ts`), après l'évaluation des animations à chaque image :

- rotation du buste autour de l'axe vertical, répartie sur les 3 os de la colonne, vers la visée, limitée à l'arc de tir ;
- rotation de la tête vers la visée, limitée à ±70° ;
- recul à chaque tir : le fusil recule de 0,15 unité et le buste bascule de 4°, retour amorti en 0,12 s ;
- éclair de bouche de 0,05 s.

Le menu principal (`MenuView`) continue de montrer le canard en `Idle` et `Running` ; il charge aussi le fusil.

### 8.2 Le fusil

- Fichier séparé : `public/3d/weapons/rifle.glb`, environ 150 triangles.
- Vieux fusil à plombs : crosse en bois, canon en fer, cerclages en ficelle.
- Origine à la poignée ; un point vide `Muzzle` au bout du canon donne le départ des tirs.
- Attaché à l'os de la main droite par `attachToBone(bone, playerMesh)`. Un simple lien de parenté sur le nœud de l'os ne convient pas : les nœuds du squelette ne suivent pas la position ni l'échelle du maillage du joueur.
- Nouvelle catégorie `weapon` dans le catalogue. Changer d'arme plus tard = changer ce modèle.

**Option, si le temps le permet** : 3 accessoires visibles selon les objets (second canon pour *Twin Barrel*, lunette pour *Long Barrel*, bonbonne colorée pour les munitions élémentaires).

### 8.3 Ennemis

| Fichier | Triangles | Description |
|---|---|---|
| `enemies/blob.glb` | ~950 (existant) | Gardé. Matériaux fusionnés en un si possible. |
| `enemies/hopper.glb` | ~300 | Petite goutte jaune, deux oreilles pointues, pieds marqués |
| `enemies/spitter.glb` | ~400 | Poire violette, bouche en tube tournée vers l'avant |
| `enemies/spiker.glb` | ~500 | Boule orange, 10 piquants |
| `enemies/lancer.glb` | ~350 | Cône bleu haut et fin, une corne, un gros œil |
| `enemies/brute.glb` | ~700 | Gros dôme rouge sombre, carapace, deux cornes |
| `enemies/king-blob.glb` | ~900 | Blob géant, couronne dorée, grande bouche |
| `enemies/elite-crown.glb` | ~60 | Petite couronne posée sur les élites |

- L'avant du modèle est marqué (yeux, bouche, corne) : la direction de tir se lit.
- Aucune animation dans les fichiers : tout est fait en code sur l'instance.

**Animations en code** (`enemy-animator.ts`), sur le visuel seulement :

| Mouvement | Effet |
|---|---|
| Repos | Respiration lente (écrasement de 3 %) |
| Marche | Saut : écrasement et étirement, avec un petit décollage |
| Alerte | Sursaut : étirement bref vers le haut |
| Gonflement (Spitter, Spiker, boss) | Grossit de 20 % puis se relâche au tir |
| Tassement (Hopper) | S'aplatit de 35 % avant le bond |
| Tremblement (Brute, boss) | Secousses latérales rapides |
| Étourdi | Affaissé, oscillation lente |

Le collisionneur est un nœud invisible et stable ; le visuel est son enfant. Les animations ne changent donc ni les collisions ni les touches.

### 8.4 PNJ

Un corps humanoïde commun (le squelette du canard, si la démarche principale de 8.1 est retenue), des têtes d'animaux et des tenues différentes. 1 500 à 2 500 triangles chacun, une animation `Idle`.

| Fichier | PNJ | Signes distinctifs |
|---|---|---|
| `npcs/mayor.glb` | Barnaby, bouc | Cornes, barbiche, haut-de-forme, écharpe rouge |
| `npcs/wizard.glb` | Ozric, grenouille | Tête large, yeux sur le dessus, chapeau pointu bleu nuit, bâton |
| `npcs/armorer.glb` | Berta, ourse | Oreilles rondes, carrure large, tablier de cuir, marteau |
| `npcs/astrologer.glb` | Fred, porc | Groin, oreilles tombantes, robe violette à étoiles, lunettes rondes |
| `npcs/villager-rabbit.glb` | Pip, lapin | Longues oreilles, salopette verte |
| `npcs/villager-fox.glb` | Rusty, renard | Museau pointu, queue touffue, gilet, casquette |

### 8.5 Décor et butin

| Fichier | Triangles | Description |
|---|---|---|
| `town/bell.glb` | ~200 | Cloche de Rappel sur un portique en bois |
| `town/cauldron.glb` | ~150 | Chaudron sur un feu |
| `town/anvil.glb` | ~120 | Enclume sur un billot |
| `town/telescope.glb` | ~150 | Télescope sur trépied |
| `lair/spike-rock.glb` | ~120 | Rocher pointu et sombre, pour le cercle du repaire |
| `pickups/crystal.glb` | ~30 | Gemme violette |
| `pickups/heart.glb` | ~80 | Cœur rouge |
| `pickups/heart-container.glb` | ~120 | Cœur dans un cerclage doré |
| `pickups/shield.glb` | ~60 | Éclat bleu en forme d'écu |
| `pickups/chest-wood.glb` | ~150 | Coffre en bois |
| `pickups/chest-iron.glb` | ~150 | Coffre cerclé de fer |
| `pickups/chest-gold.glb` | ~180 | Coffre doré |

Le demi-cœur est le cœur à échelle réduite. Les cristaux de valeur 5 et 20 sont la gemme à échelle plus grande.

### 8.6 Catalogue

Chaque modèle a sa ligne dans `modelDefinitions`. Nouvelles catégories de `ModelSlot` : `weapon`, `npc`, `pickup`. Nouveaux types d'objets de zone : `bell`, `cauldron`, `anvil`, `telescope`, `spikeRock`. `EnemyAsset` devient `'blob' | 'hopper' | 'spitter' | 'spiker' | 'lancer' | 'brute' | 'kingBlob'`.

---

## 9. Lots d'implémentation

Les lots se suivent dans cet ordre. Chacun laisse le jeu dans un état cohérent. **Fin d'un lot** :

- `npm test`, `npx eslint .` et `npx tsc --noEmit` passent ;
- les tests du lot sont écrits ;
- les nouveautés du lot ont été essayées en jeu (serveur de développement, navigateur), sans erreur dans la console ;
- la documentation du lot est à jour ;
- un commit est fait.

### Lot 0 — Fondations

1. Mettre à jour `AGENTS.md` (section *Language* ; section *Behavior* : le rechargement à chaud est autorisé pour tester) et le `README`. Ajouter `.claude/launch.json` pour lancer `npm start`.
2. Traduction : service, dictionnaires, typage ; passer tous les textes existants par le service.
3. Sauvegarde : `PlayerProfile`, `SaveService`, validation, réglages.
4. Contrat jeu–interface : `hud$`, `runState$`, `interaction$`, `gameEvent$`, `profile$`, `GameRuntime.send`.
5. Modes d'interface ; retrait de `isGameOver`.
6. Commandes : `Espace` et `E` en appuis ponctuels, suspension des commandes.
7. Supprimer `goblin`, `skeleton`, `troll`.
8. Panneau de debug : premières commandes de triche (invincibilité, téléportation, effacer la sauvegarde). Chaque lot suivant ajoute les siennes, pour ses propres essais en jeu.

**Fin** : le jeu se comporte comme avant, en deux langues, avec un profil sauvegardé (vide).

### Lot 1 — Combat du joueur

1. Camps de projectiles, tests de cercles, plus de tir ami.
2. `PlayerStats` calculées ; `Character` lit ses statistiques par un accesseur.
3. Arc de tir, orientation à l'arrêt, ligne de visée bloquée.
4. Roulade : état, invulnérabilité, recharge, traversée des ennemis.
5. Bouclier, invulnérabilité après un coup.
6. Trajectoire intégrée image par image.
7. **Modèles** : canard low poly, `Roll`, fusil.
8. Rendu : `player-rig`, recul, éclair de bouche, jauge de roulade, bouclier dans le HUD.

**Fin** : le canard low poly tient son fusil, vise de la tête et du buste, ne tire plus derrière, roule.

### Lot 2 — Ennemis

1. Cerveau à états, entrée et sortie de combat, laisse, retour.
2. Séparation et encerclement.
3. Zone sûre.
4. Les 6 comportements et leurs annonces.
5. Élites.
6. **Modèles** : Hopper, Spitter, Spiker, Lancer, Brute, couronne d'élite.
7. Rendu : `enemy-view`, `enemy-animator`, `telegraph-view`, styles de projectile.

**Fin** : six ennemis reconnaissables, qui restent près de chez eux, ne se gênent plus et ne se blessent plus.

### Lot 3 — Monde

1. Régions.
2. Village agrandi, nouvelle disposition, sans statue.
3. Repaire, routes du repaire, `towns.minX`, distances des lieux.
4. Hameaux paisibles ou occupés (`sites.occupiedHamletChance`, garde-fous).
5. Rencontres et `EncounterSystem` ; apparitions de forêt par région.
6. **Modèles** : cloche, chaudron, enclume, télescope, rocher du repaire.

**Fin** : le monde a un début sûr, une difficulté qui monte et une fin ; les lieux savent s'ils sont nettoyés.

### Lot 4 — Butin et objets

1. Objets au sol : cristaux, cœurs, éclats de bouclier, réceptacles.
2. Butin des ennemis.
3. Coffres, tables de butin, garde-fous.
4. Les 18 objets, l'inventaire, les effets d'état.
5. Projectiles : multiples, perforation, rebond, explosion, guidage.
6. **Modèles** : cristal, cœur, réceptacle, bouclier, 3 coffres.
7. Interface : compteur de cristaux, barre d'objets, panneau d'objet, annonces, icônes.

**Fin** : nettoyer un lieu rapporte ; un run transforme l'arme.

### Lot 5 — Village vivant

1. PNJ : définitions, proximité, interaction.
2. Boîte de dialogue, étiquettes dans le monde, invite.
3. Introduction du maire au premier lancement.
4. Boutique du sorcier ; application immédiate des améliorations.
5. Offre de l'armurière.
6. Textes complets, en anglais et en français.
7. **Modèles** : les 6 PNJ.

**Fin** : le village raconte l'histoire et vend la progression.

### Lot 6 — Boss

1. `Boss` : phases, choix des attaques, colère.
2. Les 6 attaques.
3. Arène : déclenchement, mur, serviteurs.
4. **Modèle** : Roi Blob.
5. Rendu : `boss-view`, annonces au sol, barre de vie.

**Fin** : le niveau a une conclusion, très dure sans objets.

### Lot 7 — Déroulé du run

1. `RunState` : statistiques, mort, victoire, abandon.
2. Écrans de fin ; passage au jour suivant.
3. Menu principal : sauvegarde, langue, remise à zéro.
4. Menu pause : abandon, objets, touches.
5. Aide des commandes.

**Fin** : la boucle complète tourne, de jour en jour.

### Lot 8 — Finitions

1. Passe d'équilibrage sur les fichiers de configuration : un run complet joué de bout en bout, puis les retours d'essai.
2. Retours visuels : particules de ramassage, ouverture de coffre, secousse légère de caméra sur les gros impacts.
3. Option : accessoires visibles du fusil.
4. Relecture de toute la documentation.

---

## 10. Tests

Seulement des tests qui portent sur le fonctionnement du jeu.

| Lot | Comportements testés |
|---|---|
| 0 | Chaque clé de traduction existe dans les deux langues. Un profil se sauve et se relit à l'identique ; une sauvegarde abîmée donne un profil neuf ; le jeu démarre sans stockage. |
| 1 | Un tir part dans l'arc et ne part pas hors de l'arc ; à l'arrêt, le corps rejoint la visée. La roulade parcourt sa distance, rend invulnérable, respecte sa recharge. Le bouclier absorbe avant la vie et se régénère après le délai. Un projectile ennemi ne blesse pas un ennemi. |
| 2 | Un ennemi hors combat reste dans son rayon et passe du temps immobile. Il rentre et se soigne au-delà de sa laisse. Deux ennemis ne finissent pas superposés. Aucun ennemi n'apparaît ni n'entre dans la zone sûre. Chaque comportement annonce son attaque avant de la lancer. |
| 3 | Le repaire est à l'extrémité opposée au village ; une route relie chaque ville au repaire ; les villes et les lieux gardent leurs distances. Une rencontre a le même contenu pour une même graine. Les hameaux sont les uns paisibles, les autres occupés ; le premier de chaque route principale est paisible. Un lieu est nettoyé quand son dernier ennemi meurt, une seule fois, même après rechargement du chunk. |
| 4 | Les tables de butin respectent leurs proportions sur un grand nombre de tirages ; les garde-fous donnent un objet au moment prévu. Les objets se cumulent jusqu'à leur maximum et pas au-delà. Les statistiques finales respectent les plafonds. Brûlure, poison et froid infligent ce qui est écrit. |
| 5 | Le coût d'un niveau suit la formule ; un achat sans solde ou au niveau maximal est refusé ; Vitality donne un demi-cœur tous les 10 niveaux. L'armurière ne vend qu'un objet par run. L'introduction du maire ne se lance qu'une fois. |
| 6 | Le boss change de phase aux seuils ; il ne répète pas une attaque ; la colère se déclenche ; le nombre de serviteurs est plafonné. |
| 7 | La mort garde les cristaux et les améliorations, perd les objets, passe au jour suivant. La victoire est enregistrée. |

Les tests existants touchés par les refontes (génération du monde, entités, commandes, menu) sont mis à jour dans le lot qui les touche.

---

## 11. Documentation à écrire

En anglais, dans `docs/`, à la fin de chaque lot.

| Fichier | Lot | Contenu |
|---|---|---|
| `docs/ui/translation.md` | 0 | Service, dictionnaires, règles d'écriture des textes |
| `docs/technical/save.md` | 0 | Profil, clés, validation, migrations |
| `docs/technical/game-ui-contract.md` | 0 | Flux, commandes, modes d'interface |
| `docs/gameplay/player-combat.md` | 1 | Statistiques, arc de tir, roulade, bouclier, projectiles |
| `docs/rendering/player-rig.md` | 1 | Squelette, fusil, rotation du buste, recul |
| `docs/gameplay/enemies.md` | 2 | Langage visuel, bestiaire, états, règles de groupe |
| `docs/rendering/enemy-animation.md` | 2 | Animations en code, annonces |
| `docs/gameplay/regions-and-encounters.md` | 3 | Régions, rencontres, nettoyage, zone sûre |
| `docs/gameplay/loot-and-items.md` | 4 | Butin, coffres, objets, effets d'état |
| `docs/gameplay/progression.md` | 5 | Cristaux, pistes du sorcier, armurière |
| `docs/gameplay/npcs-and-dialogue.md` | 5 | PNJ, postes, dialogues |
| `docs/gameplay/boss.md` | 6 | Phases, attaques, arène |
| `docs/gameplay/run-flow.md` | 7 | Journée, mort, victoire |
| `docs/ui/hud.md` | 7 | Éléments du HUD et écrans |

Mises à jour : `world-shape.md` (village, repaire), `roads-and-places.md` (routes du repaire, hameaux), `world-population.md` (objets du village), `asset-loading.md` (nouvelles catégories), `README.md`.

---

## 12. Risques et limites

### Ce que l'essai en jeu vérifie, et ce qu'il ne tranche pas

Chaque lot est essayé en jeu pendant l'implémentation (H10). Ces points se contrôlent ainsi, à l'écran :

| Point | Contrôle en jeu |
|---|---|
| Rotation du buste et de la tête | Les axes des os Mixamo ne se devinent pas : vérifier le sens et l'axe en visant dans les quatre directions. |
| Position et échelle du fusil dans la main | Capture d'écran de près, en `Idle`, en `Running` et pendant `Roll`. |
| Placement des étiquettes et du HUD | Captures à plusieurs tailles de fenêtre. |
| Lisibilité des ennemis et des annonces | Chaque ennemi vu avec la caméra du jeu, à côté des autres. |
| Fluidité avec 300 projectiles | Compteur du panneau de debug pendant le combat du boss. |

Ces points restent une affaire de goût, que l'essai automatisé ne tranche pas ; ils sont réglés au mieux, puis ajustés sur retour de jeu :

| Point | Pourquoi |
|---|---|
| Sensation de la roulade et de l'arc de tir | Durée, distance et angle sont des valeurs de départ. |
| Difficulté du boss et équilibre général | Un essai piloté par des clics ne joue pas comme un joueur. |
| Rythme d'un run | Densité des rencontres, fréquence du butin, durée totale. |

Chaque valeur concernée est dans un fichier de configuration ; les commandes de triche (section 6.9) mènent droit au point à essayer.

### Risques techniques

| Risque | Parade |
|---|---|
| Le nouveau maillage du canard se déforme mal sur le squelette Mixamo. | Solution de repli de la section 8.1 : squelette simple et animations refaites. |
| Les 6 PNJ ne peuvent pas partager le squelette du canard. | Un squelette simple commun aux PNJ, avec sa propre animation `Idle`. |
| La refonte des projectiles et des ennemis casse beaucoup de tests existants. | Les tests sont mis à jour dans le même lot, comportement par comportement. |
| Les routes du repaire laissent trop peu de place aux lieux. | Le réseau est déjà retiré jusqu'à 8 fois ; le test de génération vérifie le nombre de lieux sur plusieurs graines. |
| Trop de modèles (environ 30) pour un rendu soigné. | Budgets de triangles bas, formes simples, corps commun des PNJ, vignette de contrôle pour chacun. |
| Relancer toute la session à chaque journée est lent. | Accepté pour la v1 (H7) ; l'écran de chargement existe déjà. |

### Hors périmètre de la v1

Autres niveaux et biomes, changement d'arme, manette, écran tactile, sons et musique, succès, sauvegarde en cours de run.

---

## Annexe A : textes des dialogues

Textes de référence. Chaque ligne est une page de la boîte de dialogue.

### Barnaby — introduction (premier lancement)

| # | English | Français |
|---|---|---|
| 1 | Ah, there you are. Come closer, my friend. These old eyes are not what they were. | Ah, te voilà. Approche, mon ami. Mes vieux yeux ne sont plus ce qu'ils étaient. |
| 2 | Three weeks ago, the blobs crawled out of the eastern woods. Our soldiers marched out to meet them. Not one has come home. | Il y a trois semaines, les blobs sont sortis des bois de l'est. Nos soldats sont partis à leur rencontre. Aucun n'est rentré. |
| 3 | That leaves you. The last warrior of Reedwick. | Il ne reste que toi. Le dernier guerrier de Val-Roseau. |
| 4 | Follow the roads east. Find where the blobs come from, and what became of our soldiers. | Suis les routes vers l'est. Trouve d'où viennent les blobs, et ce que sont devenus nos soldats. |
| 5 | Beware the curse. Every dawn, the land reshuffles itself: roads, camps, whole towns. No map survives the night. | Méfie-toi de la malédiction. À chaque aube, le pays se redessine : routes, camps, villes entières. Aucune carte ne survit à la nuit. |
| 6 | Ozric tied a Recall Bell to your pack. Should you fall, it rings and drags you back here. Bruised, but breathing. | Ozric a noué une Cloche de Rappel à ton sac. Si tu tombes, elle sonne et te ramène ici. Cabossé, mais vivant. |
| 7 | Bring back the crystals the blobs leave behind. Ozric turns them into strength. And see Berta before leaving. Go well. | Rapporte les cristaux que laissent les blobs. Ozric en tire de la force. Et passe voir Berta avant de partir. Bonne route. |

### Barnaby — ensuite (une réplique au hasard)

| English | Français |
|---|---|
| East, my friend. The answers are east. They always are. | À l'est, mon ami. Les réponses sont à l'est. Comme toujours. |
| Day {day} already. The bell rang again last night. I am glad it did. | Jour {day}, déjà. La cloche a encore sonné cette nuit. Tant mieux. |
| The camps hold what the blobs stole. Clear one, and it gives something back. | Les camps gardent ce que les blobs ont volé. Nettoies-en un, il rendra quelque chose. |

Après une victoire :

| English | Français |
|---|---|
| The king of blobs, beaten! And yet the curse still turns. There must be more behind it. | Le roi des blobs, vaincu ! Et pourtant la malédiction tourne encore. Il y a autre chose derrière. |

### Ozric

| English | Français |
|---|---|
| Crystals? Hand them over. A pinch of power is still power. | Des cristaux ? Donne. Une pincée de puissance reste de la puissance. |
| Slow and steady, feathered one. Mountains are made of pinches. | Lentement mais sûrement, l'emplumé. Les montagnes sont faites de pincées. |

### Berta

Avant l'achat :

| English | Français |
|---|---|
| That old rifle needs love. Three ideas today. Only time to fit one. | Ce vieux fusil a besoin d'amour. Trois idées aujourd'hui. Le temps d'en monter une seule. |

Après l'achat :

| English | Français |
|---|---|
| Fitted and oiled. Come back tomorrow, the forge needs its rest too. | Monté et huilé. Reviens demain, la forge aussi a besoin de repos. |

### Fred — théories (une au hasard par conversation)

| # | English | Français |
|---|---|---|
| 1 | The moon is just the sun working the night shift. Same fellow, different hat. | La lune, c'est le soleil qui fait le service de nuit. Même bonhomme, autre chapeau. |
| 2 | Quantum physics is simple. A blob is both here and there until someone shoots it. Then it is mostly everywhere. | La physique quantique, c'est simple. Un blob est ici et là-bas tant que personne ne lui tire dessus. Après, il est surtout partout. |
| 3 | Black holes are not black. I dug one behind the tower. Brown, all the way down. | Les trous noirs ne sont pas noirs. J'en ai creusé un derrière la tour. Marron, jusqu'au fond. |
| 4 | The stars are tiny. They only look far away because space is shy. | Les étoiles sont minuscules. Elles ont l'air loin parce que l'espace est timide. |
| 5 | Gravity is the ground missing us. The heavier the snack, the more it is missed. | La gravité, c'est le sol qui s'ennuie de nous. Plus le goûter est lourd, plus il lui manque. |
| 6 | The universe keeps expanding because it ate too much. I understand it deeply. | L'univers s'étend parce qu'il a trop mangé. Je le comprends profondément. |
| 7 | Each time the world reshuffles, a parallel pig sneezes. I have felt it. Twice. | Chaque fois que le monde se redessine, un porc parallèle éternue. Je l'ai senti. Deux fois. |
| 8 | According to my charts, tomorrow is in retrograde. Best avoided. | D'après mes cartes, demain est rétrograde. Mieux vaut l'éviter. |
| 9 | Time is a flat circle. Like a pancake. That is why mornings repeat. | Le temps est un cercle plat. Comme une crêpe. Voilà pourquoi les matins se répètent. |
| 10 | Light travels fast, but darkness was already there, waiting. Think about it. | La lumière va vite, mais l'obscurité était déjà là, à l'attendre. Penses-y. |

Conclusion (une fois sur deux, et toujours la première fois) :

| English | Français |
|---|---|
| I love lard! | J'aime le Saindoux ! |

### Pip — conseils sur les ennemis (une réplique au hasard)

| English | Français |
|---|---|
| The spiky orange ones burst in every direction. The gaps between the spikes are the safe spots! | Les orange à piquants éclatent dans tous les sens. Entre les piquants, on ne risque rien ! |
| The yellow ones squish down right before they jump. A roll at that moment and they miss! | Les jaunes s'aplatissent juste avant de sauter. Une roulade à ce moment-là, et ils ratent ! |
| A blue one draws a red line before it shoots. Standing on that line is a bad idea. | Un bleu trace une ligne rouge avant de tirer. Rester sur cette ligne est une mauvaise idée. |
| The big horned ones charge straight ahead. A rock in their way knocks them silly. | Les gros à cornes chargent tout droit. Un rocher sur leur chemin les sonne. |
| A crown on a blob means trouble. And a better reward. | Une couronne sur un blob, ça veut dire des ennuis. Et une meilleure récompense. |

### Rusty — conseils sur le monde (une réplique au hasard)

| English | Français |
|---|---|
| Nobody shoots backwards while running. Believe me, I tried. Stand still, then turn. | Personne ne tire derrière soi en courant. Crois-moi, j'ai essayé. On s'arrête, puis on se tourne. |
| Some hamlets are still quiet, with a chest left behind. In the others, the blobs moved in. No telling which from afar. | Certains hameaux sont encore calmes, avec un coffre laissé là. Dans les autres, les blobs se sont installés. De loin, impossible de savoir. |
| Iron chests in the camps, golden ones in the towns. The towns are worth the bruises. | Coffres en fer dans les camps, en or dans les villes. Les villes valent les bleus. |
| Blue shards make a shield. It breaks first, so the heart does not. | Les éclats bleus font un bouclier. Il casse d'abord, et le cœur tient. |
| Both big roads end in the same place, far east. Nobody came back to say what waits there. | Les deux grandes routes finissent au même endroit, tout à l'est. Personne n'est revenu dire ce qui y attend. |

### Textes système (exemples de ton)

Des étiquettes, jamais de phrase adressée au joueur.

| Clé | English | Français |
|---|---|---|
| `hud.prompt.talk` | E — Talk | E — Parler |
| `hud.prompt.open` | E — Open | E — Ouvrir |
| `hud.placeCleared.camp` | Camp cleared | Camp nettoyé |
| `hud.placeCleared.hamlet` | Hamlet cleared | Hameau nettoyé |
| `hud.placeCleared.town` | Town cleared | Ville nettoyée |
| `run.dead.title` | The bell tolls | La cloche sonne |
| `run.victory.title` | Level 1 complete | Niveau 1 terminé |
| `run.backToVillage` | Back to the village | Retour au village |
| `menu.abandon` | Abandon run | Abandonner le run |
| `menu.reset` | Reset progress | Effacer la progression |
| `controls.roll` | Roll — Space | Roulade — Espace |
| `npc.fred.role` | Astrologer | Astrologue |
| `npc.barnaby.role` | Mayor | Maire |
| `npc.ozric.role` | Wizard | Sorcier |
| `npc.berta.role` | Armorer | Armurière |
| `npc.villager.role` | Villager | Villageois |

---

## Annexe B : tables d'équilibrage

Valeurs de départ. Les vitesses sont en unités par seconde ; dans `CharacterStats`, `speed` et `projectileSpeed` valent cette valeur divisée par 30.

### Ennemis

| Type | PV | Rayon de touche | Vitesse | Détection | Portée | Dégâts | Projectile | Recharge | Annonce | Rayon de balade |
|---|---|---|---|---|---|---|---|---|---|---|
| Blob | 30 | 9 | 30 | 280 | 200 | 5 | 150 u/s | 3 s | — | 60 |
| Hopper | 15 | 6 | 75 | 260 | 90 (bond) | 5 (contact) | — | 0,8 s | 0,45 s | 50 |
| Spitter | 45 | 10 | 35 | 300 | 220 | 5 | 3 × 140 u/s | 2,2 s | 0,4 s | 60 |
| Spiker | 70 | 11 | 12 | 260 | 220 | 5 | 10 × 135 u/s | 2,6 s | 0,7 s | 40 |
| Lancer | 30 | 8 | 40 | 450 | 420 | 10 | 540 u/s | 3 s | 0,9 s | 60 |
| Brute | 220 | 18 | 30 (charge 260) | 300 | 220 (charge) | 10 (contact) | — | 2,5 s | 0,7 s | 80 |

- Élite : PV ×2,5, échelle ×1,4, dégâts +5, cristaux ×3.
- Région : PV ×1 / ×1,4 / ×1,9. Vitesse des projectiles +15 % en région 3.
- Laisse : 500 pour tous.

### Joueur

| Paramètre | Valeur |
|---|---|
| Vie | 40, plafond 100 |
| Vitesse | 85 u/s |
| Dégâts / cadence | 10 / 2 par seconde |
| Projectile | 300 u/s, portée 250 |
| Arc de tir | ±100°, plafond ±180° |
| Rotation à l'arrêt | 540°/s |
| Tête | ±70° |
| Roulade | 110 unités, 0,32 s, invulnérable 0,25 s, recharge 1,1 s (plancher 0,4 s) |
| Invulnérabilité après un coup | 0,7 s |
| Bouclier temporaire | 40 au plus |
| Régénération du bouclier | Après 5 s, +5 toutes les 1,5 s |
| Aimant à cristaux / ramassage | 60 / 20 |
| Interaction | 35 |

### Économie

| Paramètre | Valeur |
|---|---|
| Coût d'un niveau du sorcier | `4 + 2n` |
| Prix de l'armurière | 30 |
| Demi-cœur / cœur sur un ennemi | 8 % / 3 %, doublés à 1 cœur ou moins |
| Coffre en fer : objet | 40 %, garanti au 1ᵉʳ coffre et après 2 coffres sans objet |
| Coffre du boss | 150 cristaux |

### Boss

| Paramètre | Valeur |
|---|---|
| PV | 2 600 |
| Seuils de phase | 66 %, 33 % |
| Pauses entre attaques | 1,2 s / 0,9 s / 0,7 s |
| Colère | Après 150 s, pauses −30 % |
| Projectiles | 110 à 160 u/s, 5 dégâts |
| Contact, Slam | 10 dégâts |
| Serviteurs | 4 par invocation, 6 vivants au plus |
| Arène | Déclenchement à 180, mur à 205 |
