# Character health bars

Implemented in `src/game/rendering/characters/character-health-bar.ts`.

- Created only when a character loses health; removed 10 s after the last hit, or when the character dies or is disposed.
- An enemy that is back home with all its health loses its bar at once (`EnemyBody.showRecovery`).
- Floats above the model's visible bounds (for an enemy, at a fixed height measured on its model at rest, so that the bar does not follow its hops), faces the camera (`BILLBOARDMODE_ALL`), and is rescaled every frame so it keeps a constant size of 70 × 8 px on screen.
- Health shrinks quickly (0.16 s); a light damage trail shows the previous value and follows after a short delay.

## Why one mesh with side-by-side quads

The bar is a single unlit mesh with vertex colors: four border quads, then three inner quads laid next to each other (health, damage trail, empty background). Each frame of the animation only moves the quad edges.

Earlier versions stacked three planes (background, damage, health) and separated them with either a depth bias (`zOffset`) or a small offset toward the camera. With the far top-down camera (about 300 units away, `minZ` 1), the layers still fought for the same depth and flickered. Since no two quads cover the same pixels now, there is no depth conflict to resolve. It also takes one draw call per bar instead of three.

All bars of a scene share one material, owned and disposed by the scene.
