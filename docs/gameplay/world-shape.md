# World shape

The world is a long horizontal strip, set in `worldConfig` (`src/game/gameplay/world/world-config.ts`).

- **Length** (x axis, left to right on screen): 16 000 units, 32 chunks of 500.
- **Height** (y axis in gameplay, z in Babylon): one fifth of the length, 3 200 units.
- **Safe draw area** (`safeDrawWorldSize`): the size minus a margin of one chunk and 30 units. Items, characters and projectiles must stay inside it (`isInWorldBounds`); border fences stand just outside it.
- **Towns**: 60, picked at random chunks, which keeps the town density of the former square world.

## Player spawn

The player always starts at the far left of the world, halfway up: `spawnDistanceFromLeftEdge` units right of the left edge of the safe draw area, at y = 0. Screen left is −x, since the camera looks toward +z.
