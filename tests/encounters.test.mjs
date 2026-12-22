import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';
import { createModelShapes } from './model-shapes.mjs';

const shapes = createModelShapes();
const seeds = ['refactor', 'roads', 'hamlets'];
const frame = 16;

/** A whole session on a seed, with bodies that never collide. */
function createSession(seed) {
    const modules = new Map();
    const load = path => loadTypeScript(`../src/game/${path}.ts`, {}, { Date }, modules);
    load('math/random').Random.setSeed(seed);
    // Grass takes no space, and most of the time to fill a chunk.
    const forest = load('gameplay/world/biomes').Biomes.biomes[load('gameplay/world/world-types').BiomeType.forest];
    forest.items = forest.items.filter(({ isGroundCover }) => !isGroundCover);
    const { Game } = load('gameplay/game');
    const { createPlayerProfile } = load('gameplay/progression/player-profile');
    const { worldConfig } = load('gameplay/world/world-config');
    const createBody = (name, position) => {
        const body = {
            name,
            position: { ...position },
            rotation: 0,
            aimDirection: 0,
            translate() {},
            setPosition: next => body.position = { ...next },
            hasLineOfSight: () => false,
            isOverlappingEnemy: () => false,
            setPassingThroughEnemies() {},
            present() {},
            showDamage() {},
            showDeath() {},
            dispose() {},
        };
        return body;
    };
    const view = {
        worldAssetShapes: shapes,
        refusedTypes: [],
        created: [],
        createPlayer: position => createBody('player', position),
        createEnemy(name, appearance, position) {
            view.created.push({ name, ...appearance, x: position.x, y: position.z });
            return createBody(name, position);
        },
        createProjectile: () => ({ position: { x: 0, y: 0, z: 0 }, obstacleDistance: 0, setPosition() {}, showImpact() {}, dispose() {} }),
        createPickup: () => ({ present() {}, showCollection() {}, dispose() {} }),
        createBoss: (radius, position) => createBody('char-king-blob', position),
        createNpc: () => ({ rotation: 0, dispose() {} }),
        createChest: () => ({ open() {}, dispose() {} }),
        isEnemySpaceAvailable: name => !view.refusedTypes.some(type => name.startsWith(`char-${type}`)),
        initializeWorld() {},
        loadChunk() {},
        unloadChunk: (_chunk, onUnloaded, shouldUnload) => shouldUnload() && onUnloaded(),
    };
    const game = new Game(view, createPlayerProfile());
    const play = duration => {
        for (let elapsed = 0; elapsed < duration; elapsed += frame) {
            game.update({ aimDirection: 0 }, frame);
        }
    };
    const session = {
        game, view, play, worldConfig,
        EnemyTypes: load('gameplay/enemies/enemy-types').EnemyTypes,
        /** Goes somewhere and waits for the chunks around to load. */
        goTo({ x, y }) {
            game.send({ type: 'debugSetInvincible', isInvincible: true });
            game.send({ type: 'debugTeleport', x, y });
            game.update({ aimDirection: 0 }, frame);
            game.update({ aimDirection: 0 }, 5000);
        },
        places: () => game.getDebugSnapshot().places,
        placeAt: ({ x, y }) => session.places().find(place => place.x === x && place.y === y),
        enemiesOf: ({ x, y }) => game.getDebugSnapshot().enemies.filter(enemy => Math.abs(enemy.spawnX - x) <= 250 && Math.abs(enemy.spawnY - y) <= 250),
    };
    return session;
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const spawnOf = enemy => ({ x: enemy.spawnX, y: enemy.spawnY });
const describe = enemies => enemies.map(({ type, isElite, spawnX, spawnY, maxHealth }) => [type, isElite, spawnX, spawnY, maxHealth].join()).sort().join(' ');

test('the region follows the distance to the village', () => {
    const { getRegion } = loadTypeScript('../src/game/gameplay/world/regions.ts');
    assert.deepEqual([7500, 3001, 3000, -2249, -2250, -7500].map(getRegion), [1, 1, 2, 2, 3, 3]);
});

test('an encounter follows its place and its region, and is the same for a seed', () => {
    const groupSizes = { 1: [4, 5], 2: [6, 7], 3: [7, 9] };
    const townSizes = { 2: [12, 14], 3: [14, 16] };
    const healthMultipliers = { 1: 1, 2: 1.4, 3: 1.9 };
    const seen = new Set();
    for (const seed of seeds) {
        const session = createSession(seed);
        const twin = createSession(seed);
        for (const place of session.places()) {
            session.goTo(place);
            const enemies = session.enemiesOf(place);
            const label = `${seed}: ${place.kind} in region ${place.region}`;
            seen.add(`${place.kind} ${place.region}`);
            if (place.status === 'peaceful' || place.kind === 'lair') {
                assert.equal(enemies.length, 0, `${label} is not empty`);
                continue;
            }
            const [min, max] = (place.kind === 'town' ? townSizes : groupSizes)[place.region];
            assert.ok(enemies.length >= min && enemies.length <= max, `${label}: ${enemies.length} enemies`);
            assert.equal(enemies.length, place.remainingEnemies, `${label} announces its enemies`);
            const elites = enemies.filter(({ isElite }) => isElite).length;
            assert.ok(place.kind === 'town' ? elites === 1 : elites <= (place.region === 3 ? 1 : 0), `${label}: ${elites} elites`);
            if (place.kind === 'town' && place.region === 3) {
                assert.equal(enemies.filter(({ type }) => type === 'brute').length, 2);
            }
            const reach = { camp: 50, hamlet: 65, town: 360 }[place.kind];
            enemies.forEach((enemy, index) => {
                assert.ok(distance(spawnOf(enemy), place) <= reach, `${label}: an enemy is too far`);
                assert.ok(enemies.slice(index + 1).every(other => distance(spawnOf(enemy), spawnOf(other)) >= 18), `${label}: enemies too close`);
                const health = session.EnemyTypes[enemy.type].stats.health * healthMultipliers[place.region] * (enemy.isElite ? 2.5 : 1);
                assert.equal(enemy.maxHealth, Math.round(health));
            });
            twin.goTo(place);
            assert.equal(describe(twin.enemiesOf(place)), describe(enemies), `${label} changes`);
        }
    }
    assert.ok(seen.has('town 2') || seen.has('town 3'));
    assert.ok(['camp 1', 'camp 2', 'camp 3'].every(kind => seen.has(kind)), [...seen].join());
});

test('a place is cleared once, when its last enemy dies, even across chunk reloads', () => {
    const session = createSession('refactor');
    const { game, goTo, placeAt, play, enemiesOf } = session;
    const camp = session.places().find(({ kind }) => kind === 'camp');
    const away = session.worldConfig.hub;
    const events = [];
    const collect = () => events.push(...game.takeEvents().filter(({ type }) => type === 'place-cleared'));
    goTo(camp);
    const total = enemiesOf(camp).length;
    assert.deepEqual([placeAt(camp).status, placeAt(camp).remainingEnemies], ['occupied', total]);

    const [first] = enemiesOf(camp);
    game.send({ type: 'debugTeleport', x: first.x, y: first.y });
    game.send({ type: 'debugKillEnemies', radius: 1 });
    play(100);
    collect();
    assert.deepEqual([placeAt(camp).status, placeAt(camp).remainingEnemies], ['occupied', total - 1]);
    goTo(away);
    goTo(camp);
    assert.equal(enemiesOf(camp).length, total - 1, 'the dead enemy does not come back');
    assert.deepEqual(events, []);

    game.send({ type: 'debugKillEnemies', radius: 240 });
    play(100);
    collect();
    assert.deepEqual([placeAt(camp).status, placeAt(camp).remainingEnemies], ['cleared', 0]);
    goTo(away);
    goTo(camp);
    play(100);
    collect();
    assert.equal(enemiesOf(camp).length, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(events)), [{ type: 'place-cleared', place: 'camp', x: camp.x, y: camp.y }]);
});

test('an enemy without any room does not keep its place from being cleared', () => {
    const session = createSession('refactor');
    const camp = session.places().find(({ kind }) => kind === 'camp');
    // Find what stands there in an identical world, then leave no room for one type.
    const twin = createSession('refactor');
    twin.goTo(camp);
    const types = twin.enemiesOf(camp).map(({ type }) => type);
    session.view.refusedTypes = [types[0]];
    session.goTo(camp);
    const expected = types.filter(type => type !== types[0]).length;
    assert.equal(session.placeAt(camp).remainingEnemies, expected);
    session.game.send({ type: 'debugKillEnemies', radius: 240 });
    session.play(100);
    assert.equal(session.placeAt(camp).status, 'cleared');
});

test('forest enemies keep away from the village and the lair, and get tougher along the way', () => {
    const typesByRegion = {
        1: ['blob', 'hopper'],
        2: ['blob', 'hopper', 'spitter', 'lancer'],
        3: ['spitter', 'hopper', 'lancer', 'spiker', 'brute'],
    };
    const counts = { 1: 0, 2: 0, 3: 0 };
    for (const seed of seeds) {
        const { goTo, view, places, worldConfig } = createSession(seed);
        const { hub, lair } = worldConfig;
        for (let x = hub.x; x >= lair.x; x -= 1500) {
            for (const y of [-1000, 500]) {
                goTo({ x, y });
            }
        }
        const isInPlace = enemy => places().some(place => Math.abs(place.x - enemy.x) <= 250 && Math.abs(place.y - enemy.y) <= 250);
        const forest = view.created.filter(enemy => !isInPlace(enemy));
        for (const enemy of forest) {
            assert.ok(distance(enemy, hub) >= hub.safeRadius, `${seed}: an enemy appears close to the village`);
            assert.ok(distance(enemy, lair) > lair.safeRadius, `${seed}: an enemy appears close to the lair`);
            const chunkX = Math.round(enemy.x / 500) * 500;
            const region = chunkX > 3000 ? 1 : chunkX > -2250 ? 2 : 3;
            assert.ok(typesByRegion[region].includes(enemy.type) && !enemy.isElite, `${enemy.type} in region ${region}`);
            counts[region]++;
        }
    }
    assert.ok(counts[1] > 0 && counts[2] > 0 && counts[3] > 0, JSON.stringify(counts));
});

test('the debug teleport reaches the edge of the closest place of a kind, on free ground', () => {
    const { game, places, play } = createSession('refactor');
    const targets = {
        camp: ({ kind }) => kind === 'camp',
        occupiedHamlet: ({ kind, status }) => kind === 'hamlet' && status === 'occupied',
        peacefulHamlet: ({ kind, status }) => kind === 'hamlet' && status === 'peaceful',
        town: ({ kind }) => kind === 'town',
        lair: ({ kind }) => kind === 'lair',
    };
    const radius = { camp: 90, hamlet: 140, town: 250, lair: 220 };
    for (const [target, matches] of Object.entries(targets)) {
        const start = game.getDebugSnapshot().player;
        game.send({ type: 'debugTeleportToPlace', place: target });
        play(100);
        const { player } = game.getDebugSnapshot();
        const closest = places().filter(matches).sort((a, b) => distance(a, start) - distance(b, start))[0];
        const away = distance(player, closest) - radius[closest.kind];
        assert.ok(away > 0 && away < 50, `${target}: ${away} from the edge`);
    }
});
