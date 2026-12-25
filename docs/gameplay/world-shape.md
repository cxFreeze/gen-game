# World shape

The world is a long horizontal strip, set in `worldConfig` (`src/game/gameplay/world/world-config.ts`).

- **Length** (x axis, +x on screen left, see [Screen orientation](#screen-orientation)): 16 000 units, 32 chunks of 500.
- **Height** (y axis in gameplay, z in Babylon): one fifth of the length, 3 200 units.
- **Safe draw area** (`safeDrawWorldSize`): the size minus a margin of one chunk and 30 units. Items, characters and projectiles must stay inside it (`isInWorldBounds`); border fences stand just outside it.
- **Towns, roads, hamlets and camps**: drawn from the seed, see [roads-and-places.md](roads-and-places.md).

## Hub town

The starting town, where the NPCs live and sell the progression (see [npcs-and-dialogue.md](npcs-and-dialogue.md)). It is fixed: always the same place and the same layout, whatever the seed.

- **Place** (`worldConfig.hub`): the center of the leftmost chunk on screen (the +x end), halfway up, with a ground of radius 220.
- **Layout** (`Biomes.zones[ZoneType.hub]`): the Recall Bell (`bell`) at the center of the plaza, six houses at 165 and a watchtower at 170 from it, doors facing it. The ring is open to the south, where the player starts, and to the east, toward the rest of the world. A cauldron, an anvil and a telescope mark the posts of the wizard, the armorer and the astrologer, who stands apart, to the west of the watchtower. The watchtower stands in the north half, to the north-west: the camera looks north, so a tall building further south would hide whoever stands behind it.
- **Models**: the town models, on their own ground disc (`hubGround`). Each item has a fixed position, rotation and variant (`FixedPlacement`).
- No enemy spawns in the hub chunk, and no biome item (trees, rocks, grass…) grows inside the hub circle (`clearingRadius`); the rest of the chunk stays forest.
- The two main roads leave the hub through the gaps of its ring (`roadExitAngles`): the north road through the east gap, the south road through the south gap, past the player spawn.

## Boss lair

The mirror of the hub, at the other end of the world (`worldConfig.lair`): `(−7500, 0)`, zone `ZoneType.lair`.

- A clearing of radius 220 on dark, cold earth (`lairGround`), in a circle of spiky rocks of varied sizes, 200 from the center.
- The circle is open over 40° to the west, on the hub side (+x): the two lair roads come in there (see [roads-and-places.md](roads-and-places.md)).
- No forest enemy appears within 600 (`lair.safeRadius`) of its center. The boss sleeps at the center (see [boss.md](boss.md)).

## Player spawn

The player always starts in the hub, `playerSpawnDistance` units south of its center, facing the plaza.

## Screen orientation

The Babylon scene is right-handed (`useRightHandedSystem`) and the camera looks toward +z, so on screen:

- **left** (west) is +x and **right** (east) is −x; the left key moves the player toward +x
- **up** (north) is +y in gameplay, +z in Babylon
