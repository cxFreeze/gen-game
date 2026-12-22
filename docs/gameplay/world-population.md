# World population

Gameplay decides where every world item goes; rendering only draws the result.

## Flow

1. `World` loads a chunk and calls `ChunkPopulator.populate(chunkX, chunkY)` (`src/game/gameplay/world/chunk-populator.ts`).
2. The populator returns plain `WorldItemPlacement` data (item type, variant index, position, vertical offset, rotation, size ratio) and a `ChunkSpace`, which tells whether a disc is clear of the solid items.
3. `GameView.loadChunk(chunk, items)` hands the list to `WorldRenderer`, which draws each item.

The result depends only on the world seed and the chunk, so a chunk is the same every time it loads.

## Rules

The placement rules live in `biomes.ts`, for each biome and zone item:

- **`drawCount`**: items per 1000 × 1000 area. Some forest chunks get `boostDrawCount` instead.
- **`placement.safeZone`**: the chunk is split into a grid of cells of this size, each holding at most one item.
- **`placement.displacementRatio`**: random shift inside the cell. A shift that would leave the chunk is mirrored back.
- **`placement.sizeRatio`**: random size variation. A few models are drawn 3 times bigger (`worldConfig.hugeSizeChance`).
- **`placement.maxVerticalDisplacement`**: random sinking into the ground, as a ratio of the item height.
- **`isGroundCover`** (grass): a small decoration. It never blocks space, and is left out of chunks holding a town.
- **`clearingRadius`** (hub, hamlets, camps, lair): no biome item grows within this radius of the chunk center, ground cover included; the rest of the chunk keeps its forest and grass.
- **`chunkPlacement`** (zone items): one item at a fixed offset from the chunk center, such as the town ground, plaza and statue (all three at the center itself). It can also fix the rotation and the variant, as every hub item does.
- **`ringPlacement`** (zone items): a random count of items evenly spread on a circle around the chunk center, from a random angle, their front facing the center: the hamlet houses, the camp rocks, the lair rocks. It can leave an `opening` in the circle and turn the items at random.

Items are placed in the order of the biome and zone lists, zone items first. A model is dropped when:

- it is a biome item inside the clearing of the hub, a hamlet, a camp or the lair;
- it is on a road, or a model closer than 4 units to one; grass may grow up to 5 units onto the road border, which blurs its edge (see [roads-and-places.md](roads-and-places.md)); only fixed zone items (grounds, plazas, the hub layout) may lie on a road;
- it is outside the world;
- its footprint sticks out of its chunk;
- its footprint overlaps a solid item placed before it.

## Enemies

When a chunk loads, `EncounterSystem` fills the place it holds; otherwise `World` adds the few enemies of the forest. Numbers, types and positions come from the seed and depend on the region: see [regions-and-encounters.md](regions-and-encounters.md). Positions are tested in gameplay against the `ChunkSpace` of the chunk. The rules of the enemies themselves are in [enemies.md](enemies.md).

## Shapes

Gameplay knows the models only through the `WorldAssetShapes` interface (`world-items.interface.ts`), implemented in rendering by `AssetShapes`:

- `getVariantCount(asset)`: how many visual variants the item type has;
- `getShape(asset, variant)`: the ground footprint at base size, the height, and whether the item is solid.

Footprints are rotated rectangles, tested with the separating axis theorem. The rotation follows the rendering convention: (x, y) → (x cos + y sin, y cos − x sin).

## Still in rendering

- **Ground tiles and border fences**: they are purely visual, so `WorldRenderer` draws them.
- **Enemy spawn check**: an enemy collider is tested against the items already drawn in its chunk (`isEnemySpaceAvailable`), through Babylon meshes. The items of a chunk that has just loaded are still waiting to be drawn, so this check only sees them later: the gameplay check is the one that keeps enemies out of the houses.
