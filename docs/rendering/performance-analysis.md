# Rendering performance analysis

Snapshot analysis (Babylon.js 9.28) of why the scene draws more than the camera sees, ordered by expected gain. The findings marked **Fixed** are done; the others still hold.

## Context

- 3×3 chunks of 500 units are loaded (1500 × 1500 units).
- The camera (y = 250, z offset −170, default FOV 0.8 rad) sees roughly 700 × 340 units of ground, about 10–15 % of the loaded area.
- Babylon frustum-culls the main pass per instance, so only that fraction should reach the GPU. Several things defeat it.

## Findings

### 1. World items are added to the scene twice

`WorldRenderer.drawItem` calls `scene.addMesh(item)` after `createInstance`, but the `AbstractMesh` constructor already adds the instance. `Scene.addMesh` does not deduplicate, so every item is in `scene.meshes` twice. Each visible instance is registered twice in its source mesh's visible-instance list and is drawn twice. Culling, collisions, picking and the debug mesh count are doubled too.

**Fixed:** the extra `addMesh` call is gone, and unloading relies on `dispose()` alone (it already removes the mesh, its collider child and its shadow-caster entry).

### 2. The shadow pass renders every loaded caster

- The shadow map's render target does no frustum culling: every enabled, visible mesh in `renderList` is drawn every frame.
- `DirectionalLight.autoUpdateExtends` (default) fits the shadow frustum to the bounding boxes of all casters, which means the whole loaded area. Shadow texel density is very low (3072 px over more than 1500 units).

**Fixed** in `LightingManager`:

- `sun.shadowFrustumSize = 1000` gives a fixed square shadow area. `setSunPosition` places the sun so the light axis hits the ground at the center of the camera view (player + 50 on z), so this area follows what is seen.
- `shadowMap.getCustomRenderList` keeps only the casters inside the light frustum (`isInFrustum` against `getTransformMatrix()` planes). The frustum is a prism along the light direction, so casters outside the view whose shadow falls inside it are kept.
- The shadow map is now 2048: about 0.5 unit per texel, sharper than before.
- Limit: in the debug sky view (camera at 2000), shadows only cover the 1000 × 1000 area around the view center.

### 3. `ScenePerformancePriority.Intermediate` turns culling off for new meshes

In this mode, the `AbstractMesh` constructor sets `alwaysSelectAsActiveMesh = true` and `isPickable = false` on every new mesh. `drawItem` resets both, but these don't:

- ground tiles (`loadGround`)
- enemies (`GamePresentation.createEnemy`), whose shadows are also drawn
- projectiles, health bars, ghost meshes and the player clone

Every enemy in the 9 chunks is therefore drawn.

**Fixed:** `GameRuntime` resets `alwaysSelectAsActiveMesh = false` on every mesh through `scene.onNewMeshAddedObservable`. `isPickable = false` is kept because line-of-sight and projectile picking rely on it.

### 4. Multi-material models

Each material is one draw call per pass (main and shadow), per visible model type.

| Model | Materials | Triangles |
|---|---|---|
| forest/flower1 | 3 | 898 |
| forest/flower2 | 3 | 858 |
| town/house1 | 5 | 3773 |
| town/statue1 | 3 (4 primitives) | 786 |
| forest/tree1 | 1 | 216 |

The flowers have been remade: they had up to 5980 triangles. A flower still costs as much as four trees. What is left to do: merge each model's materials into one flat-colour palette material.

### 5. Grass sprites are never culled

`SpriteManager` has no frustum culling: all grass sprites in the 9 chunks are rebuilt into the vertex buffer and drawn every frame. The wave animation also updates every sprite's `angle` on the CPU every frame. Fix: hide or skip animating sprites outside the view rectangle.

### 6. CPU cost scales with loaded meshes, not visible ones

Every frame Babylon walks all of `scene.meshes`, including the invisible collider instances. Fixes, by effort:

- A chunk-level candidate list (`scene.setActiveMeshCandidateProvider`) that returns only meshes of chunks intersecting the view, plus dynamic meshes.
- Loading fewer chunks behind the camera.

Removing the duplicate meshes (finding 1) already halves this cost.

### 7. Engine options

`new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true })`:

- `preserveDrawingBuffer` is not needed (no screenshots).
- `stencil` is unused.
- MSAA (`antialias = true`) is wasted because the scene renders through the FXAA post-process. Keep only one of them.

### 8. The debug panel measures the wrong thing

The panel shows `scene.meshes.length`, which counts loaded meshes, not drawn ones. Its "polys" value is `getTotalVertices() / 3`, counted before culling. Show instead:

- `scene.getActiveMeshes().length`
- `scene.getActiveIndices() / 3`
- draw calls from `SceneInstrumentation.drawCallsCounter`

## Minor

- Unloading a chunk calls `dispose` for each item, which does an `indexOf` over all scene meshes and all shadow casters: O(n²) hitches on chunk change.
- `CharacterView.hasLineOfSight` runs a `pickWithRay` over all meshes for each enemy in range, every 150 ms at most (`enemyConfig.sightInterval`).
