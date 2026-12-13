# Asset loading

`AssetManager.loadAssets(scene, signal)` (`src/game/rendering/assets/assets.ts`) loads every asset of a game session before the world is drawn.

## Where assets are declared

- **3D models**: one line each in `modelDefinitions` (`asset-catalog.ts`). A line gives:
  - the `.glb` file, relative to `public/3d/`
  - the slot it fills: world, enemy, biome or zone asset
  - its settings: scale, placement, collider, shadows, pickability
- **Variants**: models sharing a slot are variants (for example `tree1` and `tree2`). The world picks one per position with `Random.pickIndex`, so the catalog order is part of world generation.
- **Generated assets**: the ground tiles, town discs, grass sprites and projectile are built in code in `assets.ts`.

## Loading steps

1. All models download and decode in parallel. They are registered in catalog order, not completion order.
2. Multi-part models are merged into one mesh. Models marked `shouldRecenter` get their origin moved to the base center, and `targetHeight` sets their scale from their height.
3. Loading ends once the scene is ready: textures loaded and shaders compiled. It does not wait more than Babylon's ready timeout (2 minutes).
4. On abort, every model container of that session is disposed, including the ones that arrive after the abort. A new session is never overwritten by an old one.

## `GG3DAsset`

All settings are passed to the constructor and are read-only afterwards. Do not change an asset while the game runs: scale a single placed instance through `sizeRatio`, as the fences do.

- **Static assets** (`isStatic`): their materials are frozen once at load, and each placed instance gets a frozen world matrix.
- **Colliders** (`colliderSize`): the asset gets an invisible box collider sized from the model's bounding box. Characters then collide with the box, not with the model.
- **Source meshes**: they stay invisible, 250 units below the ground, so collisions and rays never hit them.
