# Roads and places

`RoadNetwork` (`src/game/gameplay/world/road-network.ts`) draws the towns, the roads and the hamlets and monster camps once per game, from the world seed. `WorldLayout` turns each place into the zone of its chunk. The settings are in `worldConfig.towns`, `worldConfig.roads` and `worldConfig.sites`.

The goal: the towns are far from the hub and the roads branch out, so the player explores before finding them.

## Towns

- Two towns, each at the center of a chunk: one in the north half (y > 0), one in the south half (y < 0).
- They stay out of the left third of the world, on the hub side (`towns.maxX`): their whole chunk is right of that line on screen.
- They stay at least 1 750 from the lair (`towns.minX`), so between x = −5 500 and x = 2 000.
- They keep the town zone: plaza, statue, houses, one tower at most and a large encounter.

## Roads

Every road is 36 units wide (`roads.width`), so a side road cannot be told from a main road by its size.

### Main roads

One road from the hub to each town.

1. It starts at the hub center and leaves through a gap of the house ring (`hub.roadExitAngles`).
2. Control points are spread every 1 400 units toward the town. Each one sways at random, up to 280 units along the road and 500 across it. The road keeps to its half of the world, at least 150 units from the middle line.
3. One or two control points per road (`sites.hamletsPerMainRoad`) move to the nearest chunk center of the road's half: a hamlet stands there, and the road crosses it.
4. A smooth curve goes through all the points (centripetal Catmull-Rom, `math/spline.ts`), sampled every 20 units. It passes exactly through the hamlet centers.
5. The roads are drawn again while they come closer than 300 units to each other away from the hub, or while one passes closer than 300 units to the other's hamlets.
6. They are cut at the edge of the hub and town plazas (radius 60).

### Lair roads

One road from each town to the lair (`kind: 'lair'`), so that a main road followed to its end leads to the boss.

- It leaves the town plaza, sways like a main road within its half of the world, then goes through the opening of the rock circle and stops 60 inside the clearing. The two roads merge in front of the entrance.
- It keeps 300 from the other main and lair roads and from the hamlets on the main roads, except near its own town (600) and near the lair (800). It is drawn again, up to 60 times, while it does not.
- The lair roads are drawn before the links and the side roads, which keep away from them. Side roads can start from them.

### Links

Two roads (`roads.linkCount`) join the two main roads.

- A link leaves a main road toward the towns and joins the other one 1 200 to 2 400 units further on (`roads.linkAhead`).
- It leaves and joins as a Y fork (see below), heading toward the towns: at both ends it looks like a fork of the main road.

### Forks

Most forks are **Y forks**, so that the player cannot tell which way is the main road:

- The two roads leaving the fork part at 25° to 45° (`roads.forkAngle`), each turning half of it from the incoming road, on opposite sides.
- To do so, the road being left bends away from the new road over 300 units (`roads.forkBendLength`), then eases back onto its course. The fork point does not move. Where a link joins a main road, the main road bends the same way just before the junction, so the two roads merge as a Y too.
- The bends are applied once every road is placed; they move a road by a few units only.

About one side road in five (`roads.wideForkChance`) leaves at **a right angle** instead, 80° to 100° (`roads.wideForkAngle`), and the road it leaves goes on straight.

Spacing:

- Near a fork, over 600 units, the new road may run close to the road it leaves or joins. Elsewhere, it keeps 150 units from every other road.
- Nothing forks where the road being left or joined turns by more than 4° between two of its points (20 units).
- Roads never fork closer than 800 units to the hub or the lair, 600 to a town, or 400 to a place or another fork, so that fork bends never overlap nor move a hamlet off its road.

## Hamlets and camps

`sites.count` (15) places in all: the hamlets on the main roads, then places at the end of side roads.

- A side road starts at a random point of an earlier road: a main road, a link or another side road. So side roads fork into more side roads.
- It runs 700 to 1 200 units (`sites.branchLength`): 40% of the way in its leaving direction, then turning further (20° to 70° after a Y fork, up to 30° either way after a right-angle fork). Its end snaps to a chunk center: the place.
- A place keeps at least 650 units from the other places, 900 from the towns, 1 100 from the hub and from the lair, and 300 from every road but its own.
- 30% (`sites.hamletChance`) of the places at the end of side roads are hamlets, the others camps: about 6 hamlets and 9 camps in all.
- If the towns leave too little room for all the places, links and lair roads, the whole network is drawn again, up to 8 times, and the draw missing the fewest is kept.

| Place | Clearing | Items | Monsters |
|-------|----------|-------|----------|
| Hamlet | town ground, radius 140 | 4 to 6 houses on a ring, doors facing the center | none when peaceful, an encounter when occupied |
| Camp | trampled earth, radius 90 | 6 to 9 rocks on a ring | an encounter |

Encounters are described in [regions-and-encounters.md](regions-and-encounters.md).

### Peaceful and occupied hamlets

Each hamlet is occupied (`Site.isOccupied`) with a chance of 50% (`sites.occupiedHamletChance`), drawn from the seed. An occupied hamlet looks like the others from afar. Two rules:

- the first hamlet along each main road is always peaceful;
- with two hamlets or more, at least one is peaceful and at least one is occupied. If the draw gives no occupied one, a hamlet is picked among those that are not first on a main road; if there is none, a camp becomes an occupied hamlet.

These rules leave more peaceful hamlets than occupied ones: about 4 and 2 per world.

## Effect on the chunks

- `WorldLayout.isNearRoad(point, radius)` tells whether a disc touches a road. Roads are indexed by chunk, so the check only looks at the roads near the point.
- The chunk populator keeps every spread and ring item off the roads (see [world-population.md](world-population.md)), so town houses and forest trees line the roads without blocking them.
- Ring items that would block a road entering or crossing a hamlet or camp are left out: the houses of a hamlet on a main road line both sides of the road.

## Drawing

Rendering only reads `roadNetwork.roads` (see `docs/rendering/asset-loading.md`). Roads use the town earth texture, lighter, mapped on the ground plane so that overlapping roads at a fork look like one.
