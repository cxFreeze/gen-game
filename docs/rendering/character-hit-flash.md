# Character hit flash

When a character loses health, its whole 3D model briefly turns red (about 0.22 s, with an ease-out fade back).

## Why a material plugin

Enemies are `InstancedMesh` copies of one source mesh, and the player is a clone. Both share their materials, so:

- changing a material color (albedo or emissive) colors every enemy of that type at once;
- `renderOverlay` and `HighlightLayer` work on the source mesh, not on individual instances.

## How it works

- `HitFlashPlugin` (`src/game/rendering/characters/hit-flash-plugin.ts`) is a Babylon material plugin. It reads a per-instance attribute `hitFlash` (0 to 1) and blends the final pixel color toward red. It also raises the alpha, so translucent models (the blob) read clearly.
- `HitFlashPlugin.enable(mesh)` registers the `hitFlash` instanced buffer on a mesh and attaches the plugin to its materials (including the sub-materials of a `MultiMaterial`). Call it on a source mesh **before** creating instances: instances copy the source's buffer values when they are created.
  - enemies: in `EnemyView`, on the asset's source mesh; the flash plays on the model, a child of the collider;
  - player: in `PlayerView`, on the cloned mesh.
- `CharacterDamageEffect` sets `mesh.instancedBuffers.hitFlash` to 1 on a hit, then fades it back to 0. `CharacterView.showDamage` plays it.

## Limits

- GLSL only (WebGL engine). A WGSL version is needed to support a WebGPU engine.
- A mesh with registered instanced buffers always renders through the instancing path, even when it has no instances (the player).
