# Asset loading

`AssetManager.loadAssets(scene, signal)` (`src/game/rendering/assets/assets.ts`) loads every asset of a game session before the world is drawn.

## Where assets are declared

- **3D models**: one line each in `modelDefinitions` (`asset-catalog.ts`). A line gives:
  - the `.glb` file, relative to `public/3d/`
  - the slot it fills: world, enemy, biome or zone asset
  - its visual and physical settings: scale, collider, shadows, pickability, whether it blocks space
- **Placement rules** (density, spacing, displacement, size variation) are not here: they belong to the gameplay biomes (see `docs/gameplay/world-population.md`).
- **Variants**: models sharing a slot are variants (for example `tree1` and `tree2`). Gameplay picks a variant index per position, so the catalog order is part of world generation.
- **Generated assets**: the ground tiles, the town, hub, hamlet and camp discs, grass sprites and projectile are built in code in `assets.ts`.
- **Earth materials**: the roads (`AssetManager.roadMaterial`) and the camp grounds reuse the town ground texture, tinted: lighter for the roads, so that they show on the town grounds they cross, darker for the trampled camps. All of them repeat it every 50 units (`townGroundTextureSize`). The road `zOffset` (5) draws roads over the forest ground (20) and the town, hamlet and camp grounds (10), under the plazas (0).
- **Roads**: one flat ribbon per road (`road-meshes.ts`), built once by `WorldRenderer` for the whole session. Each road lies 0.02 units above the previous one, so that junctions never flicker. The texture is mapped on the ground plane, not along the road, so that two roads overlapping at a fork show the same pattern.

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
