# Plan des corrections de la v1

Document de référence pour implémenter les 19 corrections demandées après la v1. Chaque correction donne le constat (ce que fait le code aujourd'hui), le changement, les fichiers touchés et la vérification attendue.

Règles inchangées : le héros est toujours le canard, pas de bruitage, pas de flèche de direction, tout texte affiché passe par les deux dictionnaires (`en.ts` est la référence), jamais de `ng build`, développement et commits directement sur `main`.

## Décisions prises par défaut

Ces choix ne figuraient pas dans la demande. Ils sont appliqués tels quels sauf avis contraire.

| # | Sujet | Choix |
|---|---|---|
| 1 | Tir en arrière | Pendant le tir, le corps du canard se tourne vers la visée et le canard peut reculer ou marcher de côté. Il ne se tord plus au-delà de ce que le buste permet |
| 2 | Ralentissement en tirant | Vitesse à 60 % tant que le bouton de tir est tenu. La roulade n'est pas ralentie |
| 3 | Harnais pivotant | Devient « +20 points de vitesse en tirant » par exemplaire (60 % → 80 % → 100 %), toujours rare, 2 au maximum |
| 4 | Objet refusé | Il est perdu, sans compensation. Échap ne refuse pas : seul le bouton le fait, pour éviter une perte par erreur |
| 5 | Armurière | Gratuite, toujours trois objets communs au choix, un seul par run |
| 6 | Aggro | Plus aucune laisse liée au point d'apparition. L'ennemi oublie le canard après 4 s passées au-delà de 1,8 fois sa portée de détection, récupère toute sa vie à cet instant, puis rentre. Sur le chemin du retour, il peut repartir au combat |
| 7 | Roulade | 65 unités en 300 ms (110 en 320 ms aujourd'hui) |
| 8 | Sniper | Nouveau concept : un blob-narval, dont la corne indique la direction du tir |
| 9 | Barnaby | Sa réplique `barnaby.camps`, qui est un conseil de jeu, est remplacée elle aussi |
| 10 | Fred | Fred, son télescope et la tour passent au nord-ouest de la place ; la petite maison du nord-ouest prend la place de la tour au sud-ouest |
| 11 | Statistiques | Bouton toujours visible dans le menu principal ; la modale liste jour, cristaux, victoires, meilleur temps et ennemis vaincus |

## Lot A — Combat du canard

### A1. Tirer dans toutes les directions, ralenti en tirant

**Constat.** `Player.update` (`src/game/gameplay/player/player.ts`) ne tire que si `getArcAim(...).isInArc` : la visée doit rester à ±100° du corps (`playerConfig.stats.fireArc`), et le corps suit le déplacement. Hors de l'arc, `PlayerView` affiche une ligne grise courte (`blockedAimLook`).

**Changement.**

- Supprimer l'arc : `getArcAim` (`fire-arc.ts`, garder `turnToward`), la statistique `fireArc` et sa limite `maxFireArc` (`player-config.ts`, `player-stats.interface.ts`, `player-stats.ts`), `isAimInArc` et `rifleDirection` de `PlayerPresentation` (une seule direction : `aimDirection`), `blockedAimLook` et `blockedAimLength` (`player-view.ts`). `canFire` du snapshot de debug ne dépend plus que de la mort et de la roulade.
- Nouvelle statistique `firingSpeed` : part de la vitesse gardée en tirant. Base 0,6, limite 1. Elle s'applique quand `commands.isFiring` est vrai et qu'aucune roulade n'est en cours, même entre deux tirs.
- Orientation du corps : tant que le tir est tenu, le corps tourne vers la visée à `idleTurnSpeed` ; sinon vers le déplacement, comme aujourd'hui. Le tir part toujours dans la direction visée, dès la première image.
- `PlayerRig` : la torsion du buste est bornée par une constante du rig (100°), plus par une statistique. Elle ne sert qu'à couvrir le temps que le corps met à se tourner.
- Animation : `PlayerPresentation` reçoit la direction du déplacement. Quand elle s'écarte de plus de 90° de celle du corps, `Running` est jouée à l'envers ; sa cadence suit la vitesse réelle, donc ralentie en tirant.
- Objet `swivel-harness` (`item-definitions.ts`) : `{ stat: 'firingSpeed', add: 0.2 }`. Textes : « +20 % de vitesse en tirant » / "+20% speed while firing". Son icône et son accessoire de fusil restent.

**Docs et tests.** `docs/gameplay/player-combat.md`, `docs/rendering/player-rig.md`, `docs/gameplay/loot-and-items.md`, `docs/technical/game-ui-contract.md` ; `tests/player-combat.test.mjs`, `tests/loot-and-items.test.mjs`.

**Vérification en jeu.** Courir vers le bas en visant vers le haut : le tir part, le canard recule face à la visée, à 60 % de sa vitesse. Relâcher : il reprend sa vitesse et se retourne. Avec un puis deux harnais (`debugGiveItem`) : 80 % puis 100 %.

### A2. Ligne de visée plus discrète

**Constat.** `aimLook` dans `player-view.ts` : rouge vif, opacité 0,8, diamètre 1,6.

**Changement.** Noir, opacité 0,3, diamètre 1,2. Vérifier la lisibilité sur l'herbe, une route, la place du village et le sol sombre du repaire ; si elle disparaît dans le repaire, monter l'opacité plutôt que changer de couleur.

### A3. Roulade plus courte

**Constat.** `playerConfig.roll` : 110 unités en 320 ms, soit quatre fois la vitesse de course.

**Changement.** `distance: 65`, `duration: 300`, `invulnerability: 240`. Recharge inchangée. Mettre à jour `docs/gameplay/player-combat.md` et les tests qui citent 110.

**Vérification.** Mesurer la distance parcourue avec `ggDebug.snapshot()` avant et après une roulade en terrain libre. Vérifier qu'elle suffit encore à sortir de la ligne d'un sniper et du saut d'un Hopper.

### A4. Animation de roulade

**Constat.** L'animation `Roll` fait tourner les hanches de 360° vers l'avant. Pendant ce temps, `PlayerRig.applyPose` continue d'appliquer aux os du buste et de la tête une rotation autour de la verticale du modèle :

- au départ, les angles de tête et de buste ne reviennent à zéro que progressivement (taux 15 et 20 par seconde) : pendant la première moitié de la roulade, le corps part en vrille ;
- au départ aussi, le corps prend d'un coup la direction de la roulade, alors que les angles du rig sont relatifs au corps : la tête saute ;
- à l'arrivée, la tête repart aussitôt vers la visée pendant que l'animation revient debout.

C'est le conflit que soupçonne la demande. À confirmer d'abord par une capture image par image d'une roulade, avant de corriger.

**Changement.** Un poids du rig, de 0 à 1, multiplie les angles de tête et de buste. Il tombe à 0 en 50 ms au début d'une roulade, y reste, puis remonte à 1 en 150 ms après elle. Au départ de la roulade, les angles sont corrigés du saut de direction du corps pour que la tête ne saute pas. Si un défaut reste visible après cela, les autres suspects sont le fondu de 0,35 vers `Roll` et le retour vers `Running` à 0,06.

**Vérification.** Roulades dans les huit directions, à l'arrêt et en course, en visant dans le dos, en tirant juste avant : aucune torsion du cou ou du buste, pas de saut de tête au départ ni à l'arrivée.

## Lot B — Ennemis

### B1. Aggro

**Constat.** `EnemyBrain.shouldLeaveCombat` (`enemy-brain.ts`) abandonne dès que l'ennemi est à plus de 500 unités de son point d'apparition (`enemyConfig.leashDistance`). La vie ne revient qu'une fois rentré (`updateReturn`), et pendant le retour l'ennemi ignore tout.

**Changement.**

- Supprimer `leashDistance` et la condition associée. Restent : canard mort, canard dans la zone sûre du village, ennemi à la limite de cette zone, ou canard perdu (`lostRatio` et `lostDelay`, inchangés).
- `body.recover()` est appelé à l'entrée dans `return`, plus à l'arrivée.
- Dans `return`, `shouldEnterCombat` est évalué comme dans `idle` et `wander` : un canard qui revient ou qui tire relance le combat.
- `maxReturnRatio` reste : un ennemi qui ne peut pas rentrer s'installe où il est.

**Docs et tests.** `docs/gameplay/enemies.md` ; `tests/enemies.test.mjs` (poursuite au-delà de 500 unités, vie rendue à l'abandon, reprise du combat pendant le retour).

**Vérification en jeu.** Attirer un Blob à plus de 600 unités de son camp : il suit. S'éloigner vite : après 4 s sa barre de vie disparaît et il rentre. Le rattraper : il attaque de nouveau.

### B2. Animations du Roi Blob

**Constat.** `BossAnimator` ne change que l'échelle, la hauteur, un décalage et deux angles d'un maillage rigide, avec un suivi exponentiel sans dépassement. La respiration vaut 3,5 % : sur un corps de cette taille, il paraît figé.

**Changement**, sans toucher aux règles du combat :

- Remplacer le suivi exponentiel par des ressorts amortis qui dépassent leur cible, comme `EnemyAnimator` le fait pour `release` et `landing` : chaque changement de forme fait trembler la gelée.
- Repos : respiration à 8 %, plus un balancement lent (roulis et tangage de quelques degrés, fréquences différentes), plus nerveux à chaque phase.
- Chaque attaque gagne une anticipation et une retombée : `fan` se penche en arrière puis se jette en avant, `ring` s'écrase puis se détend, `summon` et `rain` gardent leur tremblement avec un rebond final.
- Réaction aux coups : une impulsion sur le ressort à chaque dégât reçu, bornée pour ne pas vibrer sous un tir rapide.
- Déformation souple : un plugin de matériau, sur le modèle de `HitFlashPlugin`, décale les sommets à l'horizontale selon leur hauteur. L'amplitude suit la vitesse des ressorts : le haut du corps traîne derrière le bas quand il tourne, atterrit ou encaisse. La couronne et les dents suivent, elles font partie du maillage.
- Le collisionneur ne change jamais, comme aujourd'hui.

**Docs.** `docs/rendering/enemy-animation.md`, section *Boss*.

**Vérification en jeu.** `debugStartBossFight` puis `debugForceBossAttack` pour chacune des six attaques, dans les trois phases (`debugSetBossHealth`). À faire avec le panneau navigateur visible, sinon le jeu tourne à 2 images par seconde et rien ne se juge.

## Lot C — Village et PNJ

### C1. Villageois inquiets

**Constat.** Les dix répliques de Pip et de Rusty (`pipLines`, `rustyLines` dans `dialogues.ts`) sont des conseils de jeu.

**Changement.** Les remplacer par ces dix répliques, et `barnaby.camps` par la onzième. Les identifiants décrivent le contenu.

| Identifiant | Français | Anglais |
|---|---|---|
| `pip.brother` | Mon frère est parti avec les soldats. Il avait promis de rentrer pour la récolte. | My brother left with the soldiers. He promised to be back for the harvest. |
| `pip.night` | Je ne dors plus. La nuit, on entend la forêt mâcher. | I can't sleep anymore. At night, the forest sounds like it's chewing. |
| `pip.road` | Avant, je jouais sur la route de l'est. Maintenant, maman ne veut plus que je dépasse la cloche. | I used to play on the east road. Now mum won't let me go past the bell. |
| `pip.walls` | Tu crois qu'ils viendront jusqu'ici ? Le village n'a même pas de mur. | Do you think they'll come all the way here? The village doesn't even have a wall. |
| `pip.count` | Il y en a plus chaque matin. Je les compte depuis le toit. J'ai arrêté à cent. | There are more of them every morning. I count them from the roof. I stopped at a hundred. |
| `rusty.fields` | Mes champs sont à l'est. Enfin, ils y étaient. Maintenant, c'est de la gelée jusqu'aux genoux. | My fields are to the east. Well, they were. Now it's knee-deep jelly. |
| `rusty.winter` | Plus de marchands, plus de farine. Si ça dure, l'hiver sera long. | No more merchants, no more flour. If this goes on, it'll be a long winter. |
| `rusty.family` | J'ai de la famille dans un hameau, sur la route. Trois semaines sans nouvelles. | I have family in a hamlet down the road. Three weeks without a word. |
| `rusty.barn` | Chaque matin, je ne retrouve plus le chemin de ma propre grange. Comment défendre un pays qui change de forme ? | Every morning I can't find the way to my own barn. How do you defend a land that keeps changing shape? |
| `rusty.last` | Un seul guerrier. Voilà tout ce qu'il nous reste. Sans vouloir te vexer. | One warrior. That's all we have left. No offense. |
| `barnaby.worry` | Je compte les maisons vides chaque soir. Je n'aime pas le résultat. | I count the empty houses every evening. I don't like the total. |

**Docs et tests.** `docs/gameplay/npcs-and-dialogue.md` ; `tests/translation.test.mjs` passe tout seul si les deux dictionnaires sont à jour.

### C2. Le saindoux dans la rotation de Fred

**Constat.** `pickFred` ajoute `fred.lard` en suite d'une théorie, une fois sur deux et toujours à la première conversation.

**Changement.** `fred.lard` rejoint la liste de Fred (onze répliques, jamais deux fois de suite la même). Supprimer `lardChance`, `hasMetFred` et le champ `followUp` de `Dialogue`, devenu inutile, avec sa lecture dans `game.ts` et `dialogue-pages.ts`.

### C3. Armurière gratuite

**Constat.** `armoryConfig.price` vaut 30 ; `ArmoryOffer.canPurchase` exige les cristaux ; le bouton affiche « Acheter » et le prix.

**Changement.** Supprimer le prix : de `armory-offer.ts`, de `Game.purchaseArmoryItem`, du snapshot et de l'interaction. Renommer `purchase` en `choose` dans la classe et la commande (`chooseArmoryItem`). Dans `armory.component.html`, le bouton devient « Prendre » (`itemPanel.take`) et le compteur de cristaux de l'en-tête disparaît. La règle « Un objet par run » et le refus d'un objet déjà au maximum restent.

**Docs et tests.** `docs/gameplay/progression.md`, `docs/technical/game-ui-contract.md` ; `tests/run-flow.test.mjs` ou le test qui couvre l'armurerie.

**Vérification en jeu.** Avec 0 cristal, parler à Berta, prendre un objet : il est dans l'inventaire, le compteur n'a pas bougé, Berta dit sa réplique de fin.

### C4. Prix en rouge quand les cristaux manquent

**Constat.** Dans `upgrade-shop.component.html`, le prix est dans le bouton. Désactivé, le bouton passe à 45 % d'opacité : le prix devient presque illisible. Après C3, seule la boutique d'Ozric a des prix.

**Changement.** Quand `upgrade.cost` dépasse les cristaux, le prix et l'icône de cristal s'affichent en rouge, à pleine opacité ; seul le mot « Acheter » est atténué. Choisir un rouge dont le contraste sur le fond du panneau atteint 4,5:1. Le libellé accessible du bouton le dit aussi : nouvelle clé `shop.notEnough` (« Cristaux insuffisants » / "Not enough crystals").

**Vérification en jeu.** `debugClearSave`, ouvrir la boutique : six prix rouges et lisibles. `debugAddCrystals` : ils repassent à la couleur normale.

### C5. Fred caché par la tour

**Constat, vérifié en jeu.** Fred est à l'angle −120°, à 115 de la place. La tour est à −135°, à 170 : elle est 63 unités au sud de lui, donc entre lui et la caméra, qui regarde vers le nord. Elle masque Fred, son nom et son télescope.

**Changement** dans `biomes.ts` (zone `hub`) et `npc-definitions.ts` :

| Élément | Aujourd'hui | Après |
|---|---|---|
| Tour | −135°, 170 | −45°, 170 |
| Petite maison | −45°, 165 | −135°, 165 |
| Fred | −120°, 115 | −38°, 112 |
| Télescope | −130°, 120 | −50°, 118 |

Règle à respecter pour tout le village : aucun bâtiment au sud d'un PNJ à moins de 0,7 fois sa hauteur. Ajuster les valeurs si la tour touche les maisons voisines ou si Fred gêne Ozric.

**Docs et tests.** `docs/gameplay/npcs-and-dialogue.md`, `docs/gameplay/roads-and-places.md` si le village y est décrit ; `tests/village.test.mjs` (personne dans un bâtiment ni sur une route, et aucun centre de bâtiment dans la bande située juste au sud d'un PNJ).

**Vérification en jeu.** `debugTeleportToNpc` pour les six PNJ : chacun est entièrement visible avec son nom et son rôle, en vue du joueur. Contrôle d'ensemble en vue du ciel.

## Lot D — Interface

### D1. Refuser un objet de coffre

**Constat.** `item-panel.component.html` n'offre que « Prendre » ; `Game.send` ne connaît que `takeItem`.

**Changement.** Commande `declineItem` ; `ItemOffers` ferme l'offre sans rien donner. Dans le panneau, un bouton secondaire « Laisser » (`itemPanel.leave`, "Leave it") sous les objets, qui vaut pour toute l'offre quand il y a un choix. Le titre garde le focus à l'ouverture et Échap reste sans effet. Le compteur de garantie d'objet des coffres ne change pas : l'objet compte comme donné.

**Docs et tests.** `docs/gameplay/loot-and-items.md`, `docs/technical/game-ui-contract.md` ; `tests/loot-and-items.test.mjs`.

### D2. Retirer les touches en bas à droite

**Constat.** `gg-controls-hint` s'affiche dans `game-overlay.component.html` tant que `hud().isControlsHintVisible` est vrai.

**Changement.** Supprimer le composant `hud/controls-hint/`, `isControlsHintVisible` (snapshot, `game-observables.ts`, `debug-bridge.service.ts`) et, dans `Player`, `hasUsedControls` avec `hasWalked`, `hasFired` et `hasRolled`. La liste des commandes reste dans le menu pause.

**Docs et tests.** `docs/ui/hud.md`, `docs/technical/game-ui-contract.md` ; retirer les tests du rappel.

### D3. Menu pause stable d'une langue à l'autre

**Constat.** `DialogComponent` a `width: fit-content` et les colonnes de `game-menu.component.scss` sont en `flex-wrap` avec des largeurs qui suivent leur contenu. Les textes français sont plus longs : la fenêtre, les colonnes et les boutons changent de taille, et une colonne peut passer à la ligne.

**Changement** dans `game-menu.component.scss` :

- largeur fixe : `width: min(68rem, 100vw - marges)` ;
- colonnes en grille de trois parts égales (`repeat(3, minmax(0, 1fr))`), une seule colonne sous le point de rupture existant ;
- boutons à 100 % de leur colonne, avec une hauteur minimale qui accepte deux lignes ;
- hauteur fixe pour la colonne des objets, qui défile à l'intérieur ;
- même taille de police dans les deux langues, sans ajustement automatique.

Appliquer le même contrôle au menu principal et aux confirmations.

**Vérification.** Script dans le navigateur : relever `getBoundingClientRect()` de la fenêtre, des trois colonnes et de chaque bouton en français puis en anglais, à 1280×720 et 1920×1080. Écart toléré : 1 px.

### D4. La tête suit la souris dans le menu principal

**Constat.** `MenuView` joue `Idle` ou `Running` sans rig. La rotation de tête n'existe que dans `PlayerRig`, liée au fusil et au jeu.

**Changement.** Extraire de `PlayerRig` ce qui tourne les os par-dessus l'animation (`Joint`, `rotateInModel`, les deux observateurs avant et après les animations) dans une classe partagée, dans `rendering/characters/`. `PlayerRig` l'utilise, `MenuView` aussi, avec en plus un hochement vertical. `MenuRuntime` écoute `pointermove` sur la fenêtre et donne à la vue la position du pointeur par rapport au centre du canvas.

- Lacet : ±60°, tangage : ±20°, répartis 70 % sur la tête et le cou, 30 % sur le buste.
- Lissage au même taux que la tête en jeu. Le regard revient au centre quand le pointeur quitte la fenêtre.
- Actif aussi pendant le chargement.

À faire après le lot A, qui modifie le même rig.

**Docs et tests.** `docs/rendering/player-rig.md` ; `tests/menu-preview.test.mjs`.

**Vérification.** Déplacer le pointeur aux quatre coins et au-dessus des boutons : la tête suit sans à-coup, sans torsion visible du cou.

### D5. Statistiques dans une modale

**Constat.** `main-menu.component.ts` affiche le bloc `.progress` (jour, cristaux, victoires, meilleur temps) au-dessus du bouton « Jouer ».

**Changement.** Retirer ce bloc. Ajouter un bouton secondaire « Statistiques » (`menu.statistics`, "Statistics") sous « Jouer », qui ouvre avec `DialogService` un nouveau composant `features/main-menu/statistics/`. Une ligne par valeur, libellé à gauche, valeur à droite : jour, cristaux, Roi Blob vaincu, meilleur temps (un tiret sans victoire), ennemis vaincus (`totalEnemiesDefeated`, jamais affiché jusqu'ici). Bouton « Fermer », et Échap. Largeur fixe, comme en D3.

**Docs et tests.** `docs/ui/hud.md` ou une nouvelle page `docs/ui/menus.md` ; `tests/game-menu.test.mjs` si le menu principal y est couvert.

## Lot E — Modèles

Avec Blender en ligne de commande si le serveur MCP ne répond pas. Pour chaque modèle : rendus de face, de trois quarts et de dessus avant l'export, puis contrôle en jeu à côté des autres ennemis.

### E1. Canard

**Constat.** 3 362 triangles. Les yeux sont de grosses billes blanches cerclées qui dépassent de la tête. Les bras portent des plaques d'armure et des doigts détaillés. Le bras gauche est étiré d'environ 1,5 fois.

**Changement.**

- Yeux : plus petits, à fleur de tête, sans cercle ; une pupille sombre et un seul reflet. Regard franc, pas écarquillé.
- Bras et mains : manches simples à six ou huit pans, mains en moufle sans doigts, plus de plaques. Même longueur des deux côtés.
- Cible : 2 200 triangles au plus.
- À garder : le casque et son cimier, le squelette Mixamo de 25 os, les animations `Idle`, `Running` et `Roll`, un seul maillage avec un seul matériau et sa texture de palette, l'origine à la base, l'échelle du catalogue, et la prise de la main droite : le fusil doit tomber dans la main avec la transformation actuelle de `player-rig.ts`.

**Vérification.** Menu principal et jeu : au repos, en course, en roulade, buste tourné à 100°. `tests/menu-preview.test.mjs` et les tests du modèle passent.

### E2. Sniper (`lancer.glb`)

**Constat.** Un cône bleu de 210 triangles avec un œil et un bec. Rien ne dit qu'il tire de loin, ni dans quelle direction.

**Changement.** Un blob-narval :

- corps en goutte couché vers l'avant, bleu nuit sur le dos, ventre plus clair ;
- un seul grand œil cyan à pupille fendue, sous une arcade froncée ;
- une longue corne torsadée couleur ivoire, pointée vers l'avant, d'une fois la longueur du corps : la ligne de tir en sort ;
- deux petites nageoires à l'arrière.

De 300 à 500 triangles, ombrage plat, couleurs par sommet en RGB, origine à la base, face vers +Z. La silhouette doit se distinguer des cinq autres ennemis depuis la caméra du jeu. Mettre à jour le placement de la couronne d'élite (`crownPlacements` dans `enemy-view.ts`) et vérifier que la ligne d'annonce part bien de la corne.

### E3. Blob de base (`blob.glb`)

**Constat.** Modèle du prototype : 956 triangles, ombrage lissé, trois matériaux brillants. Il jure à côté des autres.

**Changement.** Le refaire dans le style des nouveaux : dôme à facettes de 150 à 250 triangles, ombrage plat, couleurs par sommet, un seul matériau. Vert clair, de la même famille que le Roi Blob dont il est le sujet : même forme de dôme, deux yeux simples. Aligner son échelle de catalogue sur celle des autres ennemis (10) et régler la couronne d'élite.

**Vérification commune à E2 et E3.** `debugSpawnEnemyNearPlayer` pour les six types, normaux et élites, côte à côte ; projectiles, nuage de mort et barres de vie inchangés.

## Ordre et contrôles

1. Lots A, B, C puis D, dans cet ordre : ils touchent tous les deux dictionnaires et la documentation du contrat. D4 vient après A.
2. Lot E en parallèle : il ne touche que des `.glb`, le catalogue et `crownPlacements`. A4 est revérifié une fois E1 livré.
3. Après chaque lot : `npm test`, `npx eslint .`, `npx tsc --noEmit -p tsconfig.app.json`, `npx ngc -p tsconfig.app.json --noEmit`, puis les vérifications en jeu du lot, serveur de développement lancé et panneau navigateur visible.
4. Un commit par lot sur `main`. Pas de déploiement sans demande.
