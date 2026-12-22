# Asset loading

`AssetManager.loadAssets(scene, signal)` (`src/game/rendering/assets/assets.ts`) loads every asset of a game session before the world is drawn.

## Where assets are declared

- **3D models**: one line each in `modelDefinitions` (`asset-catalog.ts`). A line gives:
  - the `.glb` file, relative to `public/3d/`
  - the slot it fills: world, enemy, NPC, weapon, pickup, biome or zone asset
  - its visual and physical settings: scale, collider, shadows, pickability, whether it blocks space
- **Placement rules** (density, spacing, displacement, size variation) are not here: they belong to the gameplay biomes (see `docs/gameplay/world-population.md`).
- **Variants**: models sharing a slot are variants (for example `tree1` and `tree2`). Gameplay picks a variant index per position, so the catalog order is part of world generation.
- **Zone models**: the hub and the hamlets reuse everything registered for the town zone, including the props that only the hub places (`bell`, `cauldron`, `anvil`, `telescope`). Camps reuse the forest rocks. `spikeRock` belongs to the lair zone.
- **Weapons** (`weapon` slot, `public/3d/weapons/`): modeled in the units of the character that holds them, with the origin at the grip, the barrel along +Z and the top along +Y. They have no scale: they take the one of their holder. The loader keeps meshes only, so an empty node such as `Muzzle` is lost: its position is a constant of `player-rig.ts` (see `player-rig.md`).
- **NPCs** (`npc` slot, `public/3d/npcs/`): one model per villager, on the skeleton of the player and at its scale (Pip at 0.9 times). They have neither a collider nor pickability here: `NpcView` adds a cylinder of a fixed size (see `docs/gameplay/npcs-and-dialogue.md`). The resting model is centered on its origin; its `Idle` animation puts the feet on it.
- **Pickups** (`pickup` slot, `public/3d/pickups/`): crystal, heart, heart container, shield and chests, at scale 10. They have no collider and are not pickable, so they stop neither characters nor projectiles. `PickupView` and `ChestView` (`rendering/loot/`) animate instances in code. The bigger crystals and the half heart are the same models at another scale, and the boss chest is the gold one.
- **Elite crown** (`eliteCrown`, a world asset): modeled in the units of the enemy models. It has no scale: it takes the one of the elite that wears it, with a placement per type in `enemy-view.ts` (see [enemy-animation.md](enemy-animation.md)).
- **Boss** (`king-blob`): fills the `enemy` slot under the name `kingBlob`. One mesh with vertex colors, recolored by the tint of `BossView`.
- **Generated assets**: the ground tiles, the town, hub, hamlet, camp and lair discs, grass sprites and projectiles (one source mesh and color per shooter, and per element of the player's shots, `projectileColors`; the core and its transparent halo are one mesh, so one draw call) are built in code in `assets.ts`.
- **Round grounds** (`soft-disc.ts`): flat discs on the ground plane, centered on their origin, so gameplay places them at the chunk center (`chunkPlacement` 0, 0, 0). The town, hub, hamlet, camp and lair grounds fade into the grass over a 30-unit fringe (`groundFringe`) centered on their radius: opaque up to a wobbling core edge, transparent at a wobbling outer edge. The wobble uses the road wavelengths (140, 47 and 19 units) rounded to whole waves around the disc, so that the edge closes. The plaza, inside the town ground, is a plain opaque disc. Textures are mapped on the ground plane: the town earth repeats every 50 units on every ground.
- **Earth materials**: the roads (`AssetManager.roadMaterial`), the camp grounds and the lair ground reuse the town ground texture, tinted: lighter for the roads, so that they show on the town grounds they cross, darker for the trampled camps, much darker and colder for the lair (`lairTint`). All of them repeat it every 50 units (`townGroundTextureSize`). The road `zOffset` (5) draws roads over the forest ground (20) and the town, hamlet, camp and lair grounds (10), under the plazas (0).
- **Roads**: one flat ribbon per road (`road-meshes.ts`), built once by `WorldRenderer` for the whole session.
  - Each cross section has four strips: a fringe fading from transparent to opaque (vertex alpha), the opaque core, and the mirrored fringe. The core reaches about 70% of the half width, the fringe about 130%.
  - Both edges wobble along the road, each side on its own: three sine waves (wavelengths 140, 47 and 19 units) with random phases, plus small random bumps every 6 units.
  - At an end in a place, the core fades out over the last 40 units into its ground. An end on another road (a branch start, both link ends) stays opaque, so that no grass shows at a crossing, even at a right angle.
  - Draw order: soft grounds and roads are transparent, and Babylon draws transparent meshes without depth, by alpha index, then back to front. Grounds get alpha index 0 and roads 1 + their layer (`soft-edge.ts`), so they are drawn before every other transparent mesh, such as projectiles, which keep the default, highest index. The marks that announce attacks get `groundMarkAlphaIndex`, above every road and below everything else but the wall of the arena (`arenaWallAlphaIndex`). Otherwise a road whose center is closer to the camera would be drawn over a projectile.
  - Each road lies 0.02 units above the previous one, so that junctions never flicker. The texture is mapped on the ground plane, not along the road, so that two roads overlapping at a fork show the same pattern.

## Vertex colors

Low-poly models without textures use one white material and store their colors in the vertices (`COLOR_0`). Export these colors as RGB, without alpha: with an alpha channel, Babylon treats the whole model as transparent, which breaks its drawing order and its depth.

## Loading steps

1. All models download and decode in parallel. They are registered in catalog order, not completion order.
2. Multi-part models are merged into one mesh. Models must be exported with their origin at the base center (see the Blender rules in `AGENTS.md`): the code does not move them.
3. Loading ends once the scene is ready: textures loaded and shaders compiled. It does not wait more than Babylon's ready timeout (2 minutes).
4. On abort, every model container of that session is disposed, including the ones that arrive after the abort. A new session is never overwritten by an old one.

## `GG3DAsset`

All settings are passed to the constructor and are read-only afterwards. Do not change an asset while the game runs: scale a single placed instance through `sizeRatio`, as the fences do.

- **Static assets** (`isStatic`): their materials are frozen once at load, and each placed instance gets a frozen world matrix.
- **Colliders** (`colliderSize`): the asset gets an invisible box collider sized from the model's bounding box. Characters then collide with the box, not with the model.
- **Pickability** (`isPickable`, default `true`): only pickable instances stop projectiles, block line of sight and hide behind the camera ghost. Flowers, fences and ground tiles are not pickable, so projectiles fly through them.
- **Shapes**: `AssetShapes` (`rendering/world/asset-shapes.ts`) measures each model for gameplay: its footprint at the asset scale and its default rotation, its height, and whether it is solid (`!ignoreCollisions`).
- **Source meshes**: they stay invisible, 250 units below the ground, so collisions and rays never hit them.
