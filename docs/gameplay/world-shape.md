# World shape

The world is a long horizontal strip, set in `worldConfig` (`src/game/gameplay/world/world-config.ts`).

- **Length** (x axis, +x on screen left, see [Screen orientation](#screen-orientation)): 16 000 units, 32 chunks of 500.
- **Height** (y axis in gameplay, z in Babylon): one fifth of the length, 3 200 units.
- **Safe draw area** (`safeDrawWorldSize`): the size minus a margin of one chunk and 30 units. Items, characters and projectiles must stay inside it (`isInWorldBounds`); border fences stand just outside it.
- **Towns**: 60, picked at random chunks, which keeps the town density of the former square world.

## Hub town

The starting town, where equipment upgrades, vendors and NPCs will live. It is fixed: always the same place and the same layout, whatever the seed.

- **Place** (`worldConfig.hub`): the center of the leftmost chunk on screen (the +x end), halfway up, with a ground of radius 180.
- **Layout** (`Biomes.zones[ZoneType.hub]`): the town plaza and statue, five houses and a watchtower on a ring around the plaza, doors facing it. The ring is open to the south, where the player starts, and to the east, toward the rest of the world.
- **Models**: the town models, on a smaller ground disc (`hubGround`). Each item has a fixed position, rotation and variant (`FixedPlacement`).
- No enemy spawns in the hub chunk, and no biome item (trees, rocks, grass…) grows inside the hub circle; the rest of the chunk stays forest.
- Random towns never land on the hub chunk.

## Player spawn

The player always starts in the hub, `playerSpawnDistance` units south of its center, facing the plaza.

## Screen orientation

The Babylon scene is right-handed (`useRightHandedSystem`) and the camera looks toward +z, so on screen:

- **left** (west) is +x and **right** (east) is −x; the left key moves the player toward +x
- **up** (north) is +y in gameplay, +z in Babylon
