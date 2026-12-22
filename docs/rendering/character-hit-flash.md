# Character hit flash

When a character loses health, its whole 3D model briefly turns red (about 0.22 s, with an ease-out fade back). The same mechanism tints an enemy under a status effect for as long as it lasts. Damage over time does not flash: the tint already shows it.

## Why a material plugin

Enemies are `InstancedMesh` copies of one source mesh, and the player is a clone. Both share their materials, so:

- changing a material color (albedo or emissive) colors every enemy of that type at once;
- `renderOverlay` and `HighlightLayer` work on the source mesh, not on individual instances.

## How it works

- `HitFlashPlugin` (`src/game/rendering/characters/hit-flash-plugin.ts`) is a Babylon material plugin. It reads a per-instance attribute `hitFlash` (a `Color4`) and blends the final pixel color toward its color, by its alpha. It also raises the alpha, so translucent models (the blob) read clearly.
- `HitFlashPlugin.enable(mesh)` registers the `hitFlash` instanced buffer on a mesh and attaches the plugin to its materials (including the sub-materials of a `MultiMaterial`). Call it on a source mesh **before** creating instances: instances get the values of the source's buffers when they are created.
  - enemies and boss: in `MonsterView`, on the asset's source mesh; the flash plays on the model, a child of the collider;
  - player: in `PlayerView`, on the cloned mesh.
- `CharacterDamageEffect` gives each character its own `Color4`: a new instance shares the object of its source, and changing it would color every enemy.
- On a hit, `CharacterView.showDamage` plays the flash: red at 80%, which fades back to the current tint, or to nothing. The flash of the boss is a soft white: red would not show on its last phase.
- `CharacterView.setTint(color)` sets the lasting tint. `EnemyView` picks it from `EnemyPresentation.status` (orange, green, light blue). `BossView` changes it on every frame for the pulse of its phases.

## Limits

- GLSL only (WebGL engine). A WGSL version is needed to support a WebGPU engine.
- A mesh with registered instanced buffers always renders through the instancing path, even when it has no instances (the player).
