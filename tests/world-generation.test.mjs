import assert from 'node:assert/strict';
import test from 'node:test';
import { getChunkKey, getNeighborChunks } from '../src/game/gameplay/world/chunk-coordinates.ts';
import { Random } from '../src/game/math/random.ts';
import { loadTypeScript } from './load-typescript.mjs';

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
    const placement = new WorldPlacement({ x: 0, y: 0, minDistance: 200 });
    Random.setSeed('refactor');
    const position = placement.getRandomPositionInChunk(500, -500, 'blob', 1);
    const count = placement.getSpawnNumber(3, 'blob', 500, -500);
    Random.setSeed('another-session');
    Random.setSeed('refactor');
    assert.deepEqual(placement.getRandomPositionInChunk(500, -500, 'blob', 1), position);
    assert.equal(placement.getSpawnNumber(3, 'blob', 500, -500), count);
    assert.ok(position.x >= 250 && position.x <= 750);
    assert.ok(position.y >= -750 && position.y <= -250);
    assert.equal(placement.isTooCloseToPlayerSpawn(199, 0), true);
    assert.equal(placement.isTooCloseToPlayerSpawn(200, 0), false);
});

test('chunk population is reproducible, keeps solid items apart and leaves grass out of towns', () => {
    const { WorldLayout } = loadTypeScript('../src/game/gameplay/world/world-layout.ts');
    const { ChunkPopulator } = loadTypeScript('../src/game/gameplay/world/chunk-populator.ts');
    const halfSizes = { house: 20, tower: 20, center: 15 };
    const nonSolid = ['flower', 'ground', 'plazaGround'];
    const shapes = {
        getVariantCount: asset => ({ tree: 2, house: 3, center: 2 })[asset.asset] ?? 1,
        getShape: asset => {
            const half = halfSizes[asset.asset] ?? 5;
            return { minX: -half, maxX: half, minZ: -half, maxZ: half, height: 2 * half, isSolid: !nonSolid.includes(asset.asset) };
        },
    };
    const layout = new WorldLayout({ playerInitX: 0, playerInitY: 0 });
    const populator = new ChunkPopulator(layout, shapes);

    let forestChunk;
    let townChunk;
    for (let x = -15; x <= 15 && (!forestChunk || !townChunk); x++) {
        for (let y = -15; y <= 15; y++) {
            const chunk = { x: x * 500, y: y * 500 };
            const isTown = layout.getZoneForChunk(`${chunk.x}/${chunk.y}`) !== null;
            if (isTown) {
                townChunk ??= chunk;
            }
            else if (Math.abs(x) > 1 || Math.abs(y) > 1) {
                forestChunk ??= chunk;
            }
        }
    }

    for (const chunk of [forestChunk, townChunk]) {
        const items = populator.populate(chunk.x, chunk.y);
        assert.deepEqual(populator.populate(chunk.x, chunk.y), items);
        for (const item of items) {
            assert.ok(Math.abs(item.x - chunk.x) <= 250 && Math.abs(item.y - chunk.y) <= 250);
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

    const forestItems = populator.populate(forestChunk.x, forestChunk.y);
    assert.ok(forestItems.some(item => item.asset.asset === 'grass'));
    assert.ok(forestItems.some(item => item.asset.asset === 'tree'));
    const townItems = populator.populate(townChunk.x, townChunk.y);
    assert.ok(!townItems.some(item => item.asset.asset === 'grass'));
    assert.ok(townItems.some(item => item.asset.asset === 'center' && item.x === townChunk.x && item.y === townChunk.y));
    assert.ok(townItems.some(item => item.asset.asset === 'house'));
});
