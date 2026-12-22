import assert from 'node:assert/strict';
import test from 'node:test';
import { getChunkKey, getNeighborChunks } from '../src/game/gameplay/world/chunk-coordinates.ts';
import { Random } from '../src/game/math/random.ts';
import { loadTypeScript } from './load-typescript.mjs';
import { createModelShapes } from './model-shapes.mjs';

const { RenderQueue } = loadTypeScript('../src/game/rendering/world/render-queue.ts');
const { WorldPlacement } = loadTypeScript('../src/game/gameplay/world/world-placement.ts', {
    './chunk-coordinates': { getChunkKey, getNeighborChunks },
    '../../math/random': { Random },
});

test('chunk coordinates preserve rounding at positive and negative boundaries', () => {
    assert.equal(getChunkKey(249, -249, 500), '0/0');
    assert.equal(getChunkKey(250, -250, 500), '500/0');
    assert.equal(getChunkKey(751, -751, 500), '1000/-1000');
    const chunks = getNeighborChunks('500/-500', 500);
    assert.equal(chunks.length, 9);
    assert.equal(new Set(chunks).size, 9);
    assert.ok(chunks.includes('500/-500'));
    assert.ok(chunks.includes('0/-1000'));
    assert.ok(chunks.includes('1000/0'));
});

test('render batches preserve order and wait for consecutive idle frames before announcing readiness', () => {
    const rendered = [];
    let readyCount = 0;
    const queue = new RenderQueue(2, 2);
    const processFrame = () => {
        if (queue.processFrame()) {
            readyCount++;
        }
    };
    processFrame();
    assert.equal(readyCount, 0);
    for (const item of [1, 2, 3]) {
        queue.enqueue(() => rendered.push(item));
    }
    processFrame();
    assert.deepEqual(rendered, [1, 2]);
    processFrame();
    queue.enqueue(() => rendered.push(4));
    processFrame();
    processFrame();
    assert.equal(readyCount, 0);
    processFrame();
    assert.deepEqual(rendered, [1, 2, 3, 4]);
    assert.equal(readyCount, 1);
    processFrame();
    assert.equal(readyCount, 1);
});

test('clearing a render queue discards pending scene operations', () => {
    let rendered = false;
    const queue = new RenderQueue(1, 0);
    queue.enqueue(() => {
        rendered = true;
    });
    queue.clear();
    const ready = queue.processFrame();
    assert.equal(rendered, false);
    assert.equal(ready, false);
});

test('seeded placement remains reproducible and keeps spawn positions inside their chunks', () => {
    const placement = new WorldPlacement();
    Random.setSeed('refactor');
    const position = placement.getRandomPositionInChunk(500, -500, 'blob', 1);
    const count = placement.getSpawnNumber(3, 'blob', 500, -500);
    Random.setSeed('another-session');
    Random.setSeed('refactor');
    assert.deepEqual(placement.getRandomPositionInChunk(500, -500, 'blob', 1), position);
    assert.equal(placement.getSpawnNumber(3, 'blob', 500, -500), count);
    assert.ok(position.x >= 250 && position.x <= 750);
    assert.ok(position.y >= -750 && position.y <= -250);
});

/** Loads the world modules sharing one random generator, seeded before the layout is drawn. */
function loadWorld(seed) {
    const modules = new Map();
    const load = path => loadTypeScript(path, {}, {}, modules);
    load('../src/game/math/random.ts').Random.setSeed(seed);
    return {
        ...load('../src/game/gameplay/world/world-layout.ts'),
        ...load('../src/game/gameplay/world/chunk-populator.ts'),
        ...load('../src/game/gameplay/world/chunk-space.ts'),
        ...load('../src/game/gameplay/world/world-types.ts'),
        ...load('../src/game/gameplay/world/world-config.ts'),
        ...load('../src/game/math/geometry.ts'),
    };
}

const halfSizes = { house: 20, tower: 20, center: 15 };
const nonSolid = ['flower', 'ground', 'plazaGround'];
const shapes = {
    getVariantCount: asset => ({ tree: 2, house: 3, center: 2, rock: 3 })[asset.asset] ?? 1,
    getShape: asset => {
        const half = halfSizes[asset.asset] ?? 5;
        return { minX: -half, maxX: half, minZ: -half, maxZ: half, height: 2 * half, isSolid: !nonSolid.includes(asset.asset) };
    },
};
const seeds = ['refactor', 'roads', 'hamlets', 'camps', 'explore'];

test('the town and road network is drawn from the seed', () => {
    const network = seed => {
        const { WorldLayout } = loadWorld(seed);
        const { towns, sites, roads } = new WorldLayout().roadNetwork;
        // The modules run in another realm: compare plain copies.
        return JSON.parse(JSON.stringify({ towns, sites, roads }));
    };
    assert.deepEqual(network('roads'), network('roads'));
    assert.notDeepEqual(network('roads'), network('other roads'));
});

test('two towns, north and south, out of the hub third, each reached from the hub by a winding main road', () => {
    for (const seed of seeds) {
        const { WorldLayout, ZoneType, worldConfig, distance2D, distanceToSegment } = loadWorld(seed);
        const layout = new WorldLayout();
        const { towns, roads } = layout.roadNetwork;
        const { hub, chunkSize } = worldConfig;
        assert.equal(towns.length, 2);
        assert.ok(towns[0].y > 0 && towns[1].y < 0, 'one town in each half');
        for (const town of towns) {
            assert.ok(town.x + chunkSize / 2 <= worldConfig.towns.maxX, `${seed}: town in the hub third`);
            assert.ok(distance2D(town, worldConfig.lair) >= 1750, `${seed}: town close to the lair`);
            assert.equal(layout.getZoneForChunk(layout.getChunk(town.x, town.y)), ZoneType.town);
        }
        const mainRoads = roads.filter(road => road.kind === 'main');
        assert.equal(mainRoads.length, 2);
        const reach = worldConfig.towns.plazaRadius + 2 * worldConfig.roads.sampleStep;
        mainRoads.forEach((road, index) => {
            const first = road.points[0];
            const last = road.points[road.points.length - 1];
            assert.ok(distance2D(first, hub) < reach, `${seed}: main road starts at the hub`);
            assert.ok(distance2D(last, towns[index]) < reach, `${seed}: main road ends at its town`);
            const sway = Math.max(...road.points.map(point => distanceToSegment(point, first, last)));
            assert.ok(sway > 150, `${seed}: main road is almost straight`);
        });
    }
});

const direction = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const turn = (from, to) => Math.abs(((to - from) * 180 / Math.PI + 540) % 360 - 180);

/**
 * How a road leaving `parent` at its first point turns from the parent's incoming course, and how the parent itself turns there.
 * With `isJoin`, `points` arrives on the parent at its last point, and turns are measured from the parent's outgoing course.
 */
function forkTurns(points, parent, isJoin = false) {
    const end = isJoin ? points[points.length - 1] : points[0];
    const index = parent.points.findIndex(point => Math.hypot(point.x - end.x, point.y - end.y) < 1e-9);
    assert.ok(index > 0 && index < parent.points.length - 1, 'the road starts on its parent');
    const [before, at, after] = [parent.points[index - 1], parent.points[index], parent.points[index + 1]];
    if (isJoin) {
        const outgoing = direction(at, after);
        return { road: turn(outgoing, direction(points[points.length - 2], end)), parent: turn(outgoing, direction(before, at)) };
    }
    const incoming = direction(before, at);
    return { road: turn(incoming, direction(end, points[1])), parent: turn(incoming, direction(at, after)) };
}

/** A shallow fork is a Y: both roads turn about half the fork angle from the incoming road. */
function isShallowFork(turns, roadsConfig) {
    const isHalfFork = value => value >= roadsConfig.forkAngle.min / 2 - 5 && value <= roadsConfig.forkAngle.max / 2 + 5;
    return isHalfFork(turns.road) && isHalfFork(turns.parent);
}

/** A wide fork leaves at about a right angle, the parent going straight on. */
function isWideFork(turns, roadsConfig) {
    return turns.road >= roadsConfig.wideForkAngle.min - 5 && turns.road <= roadsConfig.wideForkAngle.max + 5 && turns.parent <= 6;
}

test('about fifteen hamlets and camps: some crossed by a main road, the others at the end of a side road forking as a Y or at a right angle', () => {
    const zones = new Set();
    const forks = { shallow: 0, wide: 0 };
    for (const seed of seeds) {
        const { WorldLayout, ZoneType, worldConfig, distance2D, distanceToPoints } = loadWorld(seed);
        const layout = new WorldLayout();
        const { sites, roads } = layout.roadNetwork;
        assert.equal(sites.length, worldConfig.sites.count, seed);
        assert.ok(roads.every(road => road.width === worldConfig.roads.width), 'every road has the main road width');

        const mainRoads = roads.filter(road => road.kind === 'main');
        const roadHamlets = sites.filter(site => site.isOnMainRoad);
        for (const hamlet of roadHamlets) {
            assert.equal(hamlet.zone, ZoneType.hamlet);
            assert.ok(mainRoads.some(road => distanceToPoints(hamlet, road.points) < 1e-6), `${seed}: a main road misses its hamlet`);
        }
        const { min, max } = worldConfig.sites.hamletsPerMainRoad;
        assert.ok(roadHamlets.length >= 2 * min && roadHamlets.length <= 2 * max);

        const branchSites = sites.filter(site => !site.isOnMainRoad);
        const branches = roads.filter(road => road.kind === 'branch');
        assert.equal(branches.length, branchSites.length);
        branches.forEach((branch, index) => {
            const site = branchSites[index];
            zones.add(site.zone);
            assert.ok([ZoneType.hamlet, ZoneType.camp].includes(site.zone));
            const end = branch.points[branch.points.length - 1];
            assert.ok(end.x === site.x && end.y === site.y, `${seed}: branch ${index} does not reach its site`);
            const parent = roads.slice(0, roads.indexOf(branch)).find(road => distanceToPoints(branch.points[0], road.points) < 1e-9);
            assert.ok(parent, `${seed}: branch ${index} starts off the roads`);
            const turns = forkTurns(branch.points, parent);
            const isShallow = isShallowFork(turns, worldConfig.roads);
            assert.ok(isShallow || isWideFork(turns, worldConfig.roads), `${seed}: branch ${index} forks badly (${turns.road}°, road ${turns.parent}°)`);
            forks[isShallow ? 'shallow' : 'wide']++;
        });
        sites.forEach((site, index) => {
            assert.equal(layout.getZoneForChunk(layout.getChunk(site.x, site.y)), site.zone);
            for (const other of sites.slice(index + 1)) {
                assert.ok(distance2D(site, other) >= worldConfig.sites.minSpacing);
            }
        });
        for (const road of roads) {
            assert.ok(road.points.every(point => layout.isInWorldBounds(point.x, point.y)));
        }
    }
    assert.equal(zones.size, 2, 'both hamlets and camps end side roads');
    assert.ok(forks.wide > 0 && forks.shallow > 2 * forks.wide, `${forks.shallow} Y forks, ${forks.wide} right-angle forks`);
});

test('the lair mirrors the village, and a road leads there from each town', () => {
    for (const seed of seeds) {
        const { WorldLayout, ZoneType, worldConfig, distance2D } = loadWorld(seed);
        const layout = new WorldLayout();
        const { hub, lair } = worldConfig;
        assert.ok(lair.x === -hub.x && lair.y === hub.y);
        assert.equal(layout.getZoneForChunk(layout.getChunk(lair.x, lair.y)), ZoneType.lair);
        const { towns, sites, roads } = layout.roadNetwork;
        const lairRoads = roads.filter(road => road.kind === 'lair');
        assert.equal(lairRoads.length, 2);
        lairRoads.forEach((road, index) => {
            assert.ok(distance2D(road.points[0], towns[index]) < worldConfig.towns.plazaRadius + 2 * worldConfig.roads.sampleStep, `${seed}: a lair road misses its town`);
            const end = road.points[road.points.length - 1];
            assert.ok(distance2D(end, lair) < lair.radius && end.x > lair.x, `${seed}: a lair road misses the entrance`);
            // The road crosses the edge of the clearing on the village side.
            const crossing = road.points.find(point => distance2D(point, lair) <= lair.radius);
            assert.ok(Math.abs(crossing.y - lair.y) < 40 && crossing.x > lair.x);
        });
        assert.ok(sites.every(site => distance2D(site, lair) >= lair.siteMinDistance), `${seed}: a place is close to the lair`);
        const forks = roads.filter(road => road.kind === 'branch').map(road => road.points[0]);
        assert.ok(forks.every(fork => distance2D(fork, lair) >= lair.forkMinDistance), `${seed}: a road forks close to the lair`);
    }
});

test('hamlets are peaceful or occupied, and the first one along each main road is peaceful', () => {
    let occupiedCount = 0;
    let peacefulCount = 0;
    for (const seed of [...seeds, 'a', 'b', 'c', 'd', 'e', 'f']) {
        const { WorldLayout, ZoneType, distance2D, worldConfig } = loadWorld(seed);
        const { sites, roads } = new WorldLayout().roadNetwork;
        const hamlets = sites.filter(site => site.zone === ZoneType.hamlet);
        const occupied = hamlets.filter(site => site.isOccupied);
        assert.ok(hamlets.length >= 2 && occupied.length > 0 && occupied.length < hamlets.length, seed);
        occupiedCount += occupied.length;
        peacefulCount += hamlets.length - occupied.length;
        for (const road of roads.filter(({ kind }) => kind === 'main')) {
            const first = road.points.map(point => hamlets.find(hamlet => hamlet.isOnMainRoad && distance2D(point, hamlet) < 1)).find(Boolean);
            assert.ok(first && distance2D(first, worldConfig.hub) > 1000);
            assert.ok(!first.isOccupied, `${seed}: the first hamlet of a main road is occupied`);
        }
    }
    assert.ok(occupiedCount > 11 && peacefulCount > 22);
});

test('no building of the village touches a road or another building', () => {
    const modelShapes = createModelShapes();
    for (const seed of seeds) {
        const { WorldLayout, ChunkPopulator, worldConfig, distance2D, distanceToSegment, getFootprint, ChunkSpace } = loadWorld(seed);
        const layout = new WorldLayout();
        const { hub } = worldConfig;
        const buildings = new ChunkPopulator(layout, modelShapes).populate(hub.x, hub.y).items
            .filter(item => item.asset.kind === 'zone' && modelShapes.getShape(item.asset, item.variant).isSolid)
            .map(item => {
                const footprint = getFootprint(modelShapes.getShape(item.asset, item.variant), item);
                return { item, footprint, corners: footprint.corners };
            });
        const count = asset => buildings.filter(({ item }) => item.asset.asset === asset).length;
        assert.deepEqual(['house', 'tower', 'bell', 'cauldron', 'anvil', 'telescope', 'center'].map(count), [6, 1, 1, 1, 1, 1, 0]);
        const roadPoints = layout.roadNetwork.roads.flatMap(road => road.points.filter(point => distance2D(point, hub) < 400).map(point => ({ point, reach: road.width / 2 })));
        assert.ok(roadPoints.length > 0);
        const gap = (point, corners) => Math.min(...corners.map((corner, index) => distanceToSegment(point, corner, corners[(index + 1) % 4])));
        for (const { item, footprint, corners } of buildings) {
            const name = `${seed}: ${item.asset.asset}`;
            assert.ok(corners.every(corner => distance2D(corner, hub) <= hub.radius + 5), `${name} leaves the village ground`);
            assert.ok(roadPoints.every(({ point, reach }) => gap(point, corners) > reach), `${name} touches a road`);
            const others = new ChunkSpace(hub.x, hub.y);
            buildings.filter(other => other.item !== item).forEach(other => others.addSolid(other.footprint));
            assert.ok(others.isFreeForItem(footprint), `${name} touches another building`);
        }
    }
});

test('links join the two main roads, leaving one and merging into the other as Y forks', () => {
    for (const seed of seeds) {
        const { WorldLayout, worldConfig, distanceToPoints } = loadWorld(seed);
        const { roads } = new WorldLayout().roadNetwork;
        const [north, south] = roads.filter(road => road.kind === 'main');
        const links = roads.filter(road => road.kind === 'link');
        assert.equal(links.length, worldConfig.roads.linkCount, seed);
        for (const link of links) {
            const [from, to] = distanceToPoints(link.points[0], north.points) < 1e-9 ? [north, south] : [south, north];
            const leave = forkTurns(link.points, from);
            const join = forkTurns(link.points, to, true);
            assert.ok(isShallowFork(leave, worldConfig.roads), `${seed}: link leaves badly (${leave.road}°, road ${leave.parent}°)`);
            assert.ok(isShallowFork(join, worldConfig.roads), `${seed}: link joins badly (${join.road}°, road ${join.parent}°)`);
        }
    }
});

test('chunk population is reproducible, keeps solid items apart and off the roads, and fills every kind of place', () => {
    const { WorldLayout, ChunkPopulator, ZoneType, worldConfig } = loadWorld('refactor');
    const layout = new WorldLayout();
    const populator = new ChunkPopulator(layout, shapes);
    const populate = ({ x, y }) => populator.populate(x, y).items;
    const { chunkSize } = worldConfig;
    const { towns, sites, roads } = layout.roadNetwork;
    const fixedAssets = ['ground', 'plazaGround', 'center'];
    const lairItems = populate(worldConfig.lair).filter(item => item.asset.asset === 'spikeRock');
    assert.ok(lairItems.length > 15, 'the lair is ringed with rocks');
    assert.ok(lairItems.every(item => Math.abs(Math.atan2(item.y, item.x - worldConfig.lair.x)) > 0.3), 'the ring is open on the village side');

    const chunkOf = point => ({ x: Math.round(point.x / chunkSize) * chunkSize, y: Math.round(point.y / chunkSize) * chunkSize });
    // Every place, and a few chunks crossed by each main road.
    const roadChunks = roads.filter(road => road.kind === 'main').flatMap(road => [0.3, 0.6].map(ratio => chunkOf(road.points[Math.floor(road.points.length * ratio)])));
    const chunks = [...towns, ...sites.slice(0, 5), ...roadChunks, worldConfig.lair];
    let forestChunk;
    for (let x = -14; x <= 14 && !forestChunk; x++) {
        const chunk = { x: x * chunkSize, y: chunkSize };
        if (layout.getZoneForChunk(layout.getChunk(chunk.x, chunk.y)) === null) {
            forestChunk = chunk;
        }
    }
    chunks.push(forestChunk);

    for (const chunk of chunks) {
        const items = populate(chunk);
        assert.deepEqual(populate(chunk), items);
        for (const item of items) {
            assert.ok(Math.abs(item.x - chunk.x) <= 250 && Math.abs(item.y - chunk.y) <= 250);
            // Grass may grow onto the road border, never in its middle; other items stay off the road.
            const allowedOverlap = item.asset.asset === 'grass' ? -5 : 0;
            if (!fixedAssets.includes(item.asset.asset)) {
                assert.ok(!layout.isNearRoad(item, allowedOverlap), `${item.asset.asset} stands on a road`);
            }
        }
        // Squares that do not overlap keep their inscribed circles apart.
        const solids = items.filter(item => shapes.getShape(item.asset, item.variant).isSolid && item.asset.asset !== 'grass');
        for (let first = 0; first < solids.length; first++) {
            for (let second = first + 1; second < solids.length; second++) {
                const [a, b] = [solids[first], solids[second]];
                const radius = item => (halfSizes[item.asset.asset] ?? 5) * item.sizeRatio;
                assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= radius(a) + radius(b) - 1e-9, `${a.asset.asset} overlaps ${b.asset.asset}`);
            }
        }
    }

    const roadGrass = chunks.flatMap(populate).filter(item => item.asset.asset === 'grass' && layout.isNearRoad(item, 0));
    assert.ok(roadGrass.length > 0, 'grass blurs the road borders');

    const assetsIn = chunk => populate(chunk).map(item => item.asset.asset);
    const forestItems = assetsIn(forestChunk);
    assert.ok(forestItems.includes('grass') && forestItems.includes('tree'));
    const town = towns[0];
    const townItems = populate(town);
    assert.ok(!townItems.some(item => item.asset.asset === 'grass'));
    assert.ok(townItems.some(item => item.asset.asset === 'center' && item.x === town.x && item.y === town.y));
    assert.ok(townItems.some(item => item.asset.asset === 'house'));
    const hamlet = sites.find(site => site.zone === ZoneType.hamlet && !site.isOnMainRoad);
    assert.ok(assetsIn(hamlet).includes('house'));
    const roadHamlet = sites.find(site => site.isOnMainRoad);
    assert.ok(assetsIn(roadHamlet).includes('house'), 'a hamlet crossed by a main road keeps houses beside the road');
    const camp = sites.find(site => site.zone === ZoneType.camp);
    assert.ok(assetsIn(camp).includes('rock'));
    for (const site of [hamlet, camp]) {
        const clearing = populate(site).filter(item => item.asset.kind === 'biome' && Math.hypot(item.x - site.x, item.y - site.y) < 80);
        assert.equal(clearing.length, 0, `forest inside the clearing at ${site.x}/${site.y}`);
    }
});
