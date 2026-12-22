# Regions and encounters

The world gets harder with the distance to the village, and its places hold fixed groups of enemies that can be cleared.

## Regions

`world/regions.ts`. The progress goes from 0 at the village to 1 at the lair, along x only.

| Region | Progress | x | Enemy health | Enemy projectile speed |
|---|---|---|---|---|
| 1 | under 0.30 | over 3 000 | ×1 | ×1 |
| 2 | under 0.65 | over −2 250 | ×1.4 | ×1 |
| 3 | from 0.65 | −2 250 and under | ×1.9 | ×1.15 |

Damage does not depend on the region. A place or a forest chunk takes the region of its center.

## Forest

`World` adds lone enemies and small groups to the chunks that hold no place. `regionRules[region].forest` gives the average number of draws per chunk (Poisson law) and the weight of each enemy:

| Region | Draws per chunk | Weights |
|---|---|---|
| 1 | 0.35 | Blob 70, 3 Hoppers 30 |
| 2 | 0.5 | Blob 40, 3 Hoppers 25, Spitter 20, Lancer 15 |
| 3 | 0.7 | Spitter 30, 3 Hoppers 25, Lancer 20, Spiker 15, Brute 10 |

Hoppers always come in groups of three, within 30 of the first one on each axis. An enemy whose position falls within 900 of the village (`hub.safeRadius`) or 600 of the lair (`lair.safeRadius`) is dropped (`isEnemySpawnAllowed`).

## Encounters

`world/encounters.ts`: `createEncounter(place)` gives the list of the enemies of a place, always the same for a seed.

- **Camps and occupied hamlets** share three models per region, each with a fixed part and a few extra enemies: 4 to 5 enemies in region 1, 6 to 7 in region 2, 7 to 9 in region 3, where 30% of the groups have an elite.
- **Towns** hold 12 to 14 enemies in region 2, 14 to 16 in region 3, always with one elite. In region 3, two are Brutes. The others are drawn with the weights of the forest, one by one.
- An elite is one of the enemies of the group, never a Brute.
- The village, peaceful hamlets and the lair have no encounter. The lair has its [boss](boss.md).

## Placement

`EncounterSystem` (`world/encounter-system.ts`) places the enemies when the chunk loads, the biggest first:

- within 50 of the center in a camp, within 65 in a hamlet, anywhere in the chunk in a town;
- clear of the solid items of the chunk (`ChunkSpace`), at least 18 from each other, and without overlapping bodies when there is room.

Positions are kept for the next loads. An enemy that finds no room in 200 tries is removed from the encounter, so it never keeps the place from being cleared. The enemies of a place form one group (`groupId`: the chunk).

## Clearing a place

The lair is cleared by the death of the boss (`clearLair`). For the others:

`EncounterSystem` listens to `EnemySystem.onEnemyDeath`. A place is cleared when no enemy of its encounter is left alive, wherever the last one dies. This happens once: `EnemySystem` remembers deaths by chunk and slot, so a chunk that loads again does not bring them back. The game then sends the `place-cleared` event (see `docs/technical/game-ui-contract.md`).

`getPlaces()` returns the state of every place (`PlaceState`, `world/place.interface.ts`):

| Field | Content |
|---|---|
| `kind`, `x`, `y`, `chunk`, `region` | What and where; the position is the center |
| `status` | `peaceful`, `occupied` or `cleared` |
| `remainingEnemies` | Enemies left alive. The boss counts as one, its servants do not count |
| `rewardPosition` | The free spot closest to the center, for a chest: the center itself in a camp or a hamlet, beside the statue in a town. `null` until the chunk has loaded once |

The callback given to the constructor of `EncounterSystem` receives the same state when a place is cleared.
