import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
import '@babylonjs/core/Collisions/collisionCoordinator.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Scene } from '@babylonjs/core/scene.js';
import { loadTypeScript } from './load-typescript.mjs';
import { createModelShapes } from './model-shapes.mjs';

const frame = 16;
const shapes = createModelShapes();
const plain = value => JSON.parse(JSON.stringify(value));

/** The gameplay modules sharing one random generator. */
function loadGame(seed = 'village') {
    const modules = new Map();
    const load = path => loadTypeScript(`../src/game/${path}.ts`, {}, {}, modules);
    load('math/random').Random.setSeed(seed);
    return load;
}

function createView() {
    const body = () => ({
        position: { x: 0, y: 0, z: 0 }, rotation: 0, obstacleDistance: Infinity,
        translate(x, z) {
            this.position = { x: this.position.x + x, y: 0, z: this.position.z + z };
        },
        setPosition(position) {
            this.position = position;
        },
        hasLineOfSight: () => false, isOverlappingEnemy: () => false, setPassingThroughEnemies() {}, present() {},
        showDamage() {}, showDeath() {}, showImpact() {}, open() {}, dispose() {},
    });
    return {
        worldAssetShapes: shapes,
        createPlayer: position => ({ ...body(), position, name: 'player' }),
        createEnemy: name => ({ ...body(), name }),
        createNpc: body, createProjectile: body, createPickup: body, createChest: body,
        isEnemySpaceAvailable: () => true,
        initializeWorld() {}, loadChunk() {}, unloadChunk() {},
    };
}

function createGame({ seed, profile = {} } = {}) {
    const load = loadGame(seed);
    const { Game, createPlayerProfile } = load('gameplay/game');
    const game = new Game(createView(), { ...createPlayerProfile(), hasSeenIntro: true, ...profile });
    const wait = (duration = frame, commands = {}) => {
        for (let elapsed = 0; elapsed < duration; elapsed += frame) {
            game.update({ aimDirection: 0, ...commands }, frame);
        }
    };
    const ui = () => game.getUiSnapshot();
    const press = () => game.update({ aimDirection: 0, interactPressed: true }, frame);
    const goTo = npc => {
        game.send({ type: 'debugTeleportToNpc', npc });
        wait();
    };
    const talk = npc => {
        goTo(npc);
        press();
        return ui().interaction;
    };
    return { game, wait, ui, press, goTo, talk, send: command => game.send(command), debug: () => game.getDebugSnapshot() };
}

test('no villager stands in a building, against a wall, on a road or hidden behind a building', () => {
    for (const seed of ['refactor', 'roads', 'hamlets', 'camps', 'explore']) {
        const load = loadGame(seed);
        const { WorldLayout } = load('gameplay/world/world-layout');
        const { ChunkPopulator } = load('gameplay/world/chunk-populator');
        const { getFootprint, ChunkSpace } = load('gameplay/world/chunk-space');
        const { worldConfig: { hub } } = load('gameplay/world/world-config');
        const { distanceToPoints, distanceToSegment } = load('math/geometry');
        const { npcConfig, npcDefinitions } = load('gameplay/npcs/npc-definitions');
        const layout = new WorldLayout();
        const buildings = new ChunkPopulator(layout, shapes).populate(hub.x, hub.y).items
            .filter(item => item.asset.kind === 'zone' && shapes.getShape(item.asset, item.variant).isSolid)
            .map(item => ({ name: item.asset.asset, footprint: getFootprint(shapes.getShape(item.asset, item.variant), item) }));
        assert.equal(npcDefinitions.length, 6);
        for (const npc of npcDefinitions) {
            const space = new ChunkSpace(hub.x, hub.y);
            buildings.forEach(({ footprint }) => space.addSolid(footprint));
            const { radius } = npcConfig;
            const footprint = getFootprint({ minX: -radius, maxX: radius, minZ: -radius, maxZ: radius }, { x: npc.x, y: npc.y, rotation: 0, sizeRatio: 1 });
            assert.ok(space.isFreeForItem(footprint), `${seed}: ${npc.id} is inside a building`);
            for (const { name, footprint: { corners } } of buildings.filter(building => building.name === 'house' || building.name === 'tower')) {
                const gap = Math.min(...corners.map((corner, index) => distanceToSegment(npc, corner, corners[(index + 1) % 4])));
                assert.ok(gap > radius + 10, `${seed}: ${npc.id} is against a ${name} (${gap})`);
                // The camera looks north (+y) from above: a building just south of a villager stands between the two.
                const center = { x: (corners[0].x + corners[2].x) / 2, y: (corners[0].y + corners[2].y) / 2 };
                const isInFront = Math.abs(center.x - npc.x) < 45 && npc.y - center.y > 0 && npc.y - center.y < 95;
                assert.ok(!isInFront, `${seed}: a ${name} hides ${npc.id} from the camera`);
            }
            for (const road of layout.roadNetwork.roads) {
                assert.ok(distanceToPoints(npc, road.points) > road.width / 2 + radius, `${seed}: ${npc.id} is on a road`);
            }
        }
    }
});

test('a close villager turns to the player and can be talked to, then goes back to its post', () => {
    const { wait, ui, goTo, talk, send, debug } = createGame();
    const getFred = () => debug().npcs.find(({ id }) => id === 'fred');
    assert.equal(ui().hud.prompt, null);
    goTo('fred');
    assert.equal(ui().hud.prompt, 'talk');
    send({ type: 'debugTeleport', x: getFred().x + 25, y: getFred().y });
    assert.equal(getFred().isFacingPlayer, false);
    wait(1500);
    assert.equal(getFred().isFacingPlayer, true);
    const { kind, npc } = talk('fred');
    assert.deepEqual([kind, npc], ['dialogue', 'fred']);
    assert.equal(ui().hud.prompt, null, 'No prompt during a conversation');
    send({ type: 'endInteraction' });
    assert.equal(ui().interaction, null);
    send({ type: 'debugReturnToVillage' });
    wait();
    assert.equal(ui().hud.prompt, null);
});

test('the introduction of the mayor starts by itself once, after the loading, and is remembered', () => {
    const { game, wait, ui, send } = createGame({ profile: { hasSeenIntro: false } });
    wait(3000);
    assert.equal(ui().interaction, null, 'Nothing starts behind the loading screen');
    game.onLoaded();
    wait(1400);
    assert.equal(ui().interaction, null);
    wait(200);
    assert.equal(ui().interaction.dialogue, 'barnaby.intro');
    assert.equal(ui().profile.hasSeenIntro, false);
    send({ type: 'endInteraction' });
    assert.equal(ui().profile.hasSeenIntro, true);
    wait(5000);
    assert.equal(ui().interaction, null);

    const next = createGame({ profile: ui().profile });
    next.game.onLoaded();
    next.wait(5000);
    assert.equal(next.ui().interaction, null);
    next.send({ type: 'debugResetIntro' });
    assert.equal(next.talk('barnaby').dialogue, 'barnaby.intro');
});

test('the mayor varies his lines, repeats his introduction and reacts to a victory', () => {
    const getLines = (profile, count) => {
        const { talk, send } = createGame({ profile });
        return Array.from({ length: count }, () => {
            const { dialogue, params } = talk('barnaby');
            assert.equal(params.day, profile.day);
            send({ type: 'endInteraction' });
            return dialogue;
        });
    };
    const lines = getLines({ day: 4 }, 30);
    assert.deepEqual([...new Set(lines)].sort(), ['barnaby.day', 'barnaby.east', 'barnaby.intro', 'barnaby.worry']);
    assert.equal(lines[2], 'barnaby.intro');
    assert.equal(getLines({ day: 4, victories: 1 }, 1)[0], 'barnaby.victory');
    const firstDayLines = getLines({ day: 1 }, 30);
    assert.deepEqual([...new Set(firstDayLines)].sort(), ['barnaby.east', 'barnaby.intro', 'barnaby.worry'], 'The bell has not rung yet');
});

test('lard is one of the lines of Fred, as likely as any other, and he never repeats a line at once', () => {
    const counts = new Map();
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
        const { ui, talk, send } = createGame({ seed });
        let previous = null;
        for (let index = 0; index < 60; index++) {
            const { dialogue } = talk('fred');
            assert.notEqual(dialogue, previous);
            counts.set(dialogue, (counts.get(dialogue) ?? 0) + 1);
            previous = dialogue;
            send({ type: 'continueInteraction' });
            assert.equal(ui().interaction, null, 'Nothing follows a line');
        }
    }
    assert.equal(counts.size, 11);
    const lardShare = counts.get('fred.lard') / 360;
    assert.ok(Math.abs(lardShare - 1 / 11) < 0.05, `${lardShare}`);
});

test('each upgrade level costs 4 + 2n crystals, and is refused without them or at the maximum', () => {
    const { ui, send, debug } = createGame({ profile: { crystals: 9 } });
    const getPower = () => debug().upgrades.find(({ id }) => id === 'power');
    const { damage } = debug().player.stats;
    assert.deepEqual([getPower().cost, getPower().canPurchase], [4, true]);
    send({ type: 'purchaseUpgrade', id: 'power' });
    assert.equal(ui().hud.crystals, 5);
    assert.equal(ui().profile.upgrades.power, 1);
    assert.ok(Math.abs(debug().player.stats.damage - damage * 1.01) < 1e-9, 'The upgrade applies at once');
    assert.deepEqual([getPower().cost, getPower().canPurchase], [6, false]);
    send({ type: 'purchaseUpgrade', id: 'power' });
    send({ type: 'purchaseUpgrade', id: 'unknown' });
    assert.equal(ui().hud.crystals, 5);
    assert.equal(ui().profile.upgrades.power, 1);

    send({ type: 'debugAddCrystals', amount: 100000 });
    for (const { id, maxLevel } of debug().upgrades) {
        send({ type: 'debugSetUpgradeLevel', upgrade: id, level: 0 });
        const { crystals } = ui().hud;
        for (let level = 0; level < maxLevel + 5; level++) {
            send({ type: 'purchaseUpgrade', id });
        }
        assert.equal(ui().profile.upgrades[id], maxLevel);
        assert.equal(crystals - ui().hud.crystals, 4 * maxLevel + maxLevel * (maxLevel - 1), id);
        const { cost, canPurchase, nextEffect } = debug().upgrades.find(upgrade => upgrade.id === id);
        assert.deepEqual([cost, canPurchase, nextEffect], [null, false, null]);
    }
    const { stats } = debug().player;
    const expected = { health: 80, damage: 15, speed: 85 * 1.2, fireRate: 2.6, rollCooldown: 880, crystalGain: 1.5, heartChance: 1.25 };
    for (const [stat, value] of Object.entries(expected)) {
        assert.ok(Math.abs(stats[stat] - value) < 1e-6, `${stat}: ${stats[stat]}`);
    }
});

test('Vitality gives half a heart every 10 levels, full at once and at the start of the next run', () => {
    const { ui, send, debug } = createGame({ profile: { crystals: 10000 } });
    for (let level = 1; level <= 25; level++) {
        send({ type: 'purchaseUpgrade', id: 'vitality' });
        const health = 40 + 5 * Math.floor(level / 10);
        assert.deepEqual([ui().hud.health, ui().hud.maxHealth], [health, health], `level ${level}`);
        assert.equal(debug().upgrades.find(({ id }) => id === 'vitality').step.done, level % 10);
    }
    const next = createGame({ profile: ui().profile });
    assert.deepEqual([next.ui().hud.health, next.ui().hud.maxHealth], [50, 50]);
});

test('the wizard opens his shop after his line', () => {
    const { ui, talk, send } = createGame({ profile: { crystals: 4 } });
    assert.equal(talk('ozric').service, 'upgrades');
    send({ type: 'continueInteraction' });
    assert.deepEqual([ui().interaction.kind, ui().interaction.service, ui().interaction.upgrades.length], ['shop', 'upgrades', 6]);
    send({ type: 'purchaseUpgrade', id: 'haste' });
    assert.equal(ui().interaction.upgrades.find(({ id }) => id === 'haste').level, 1);
    send({ type: 'endInteraction' });
    assert.equal(ui().interaction, null);
    talk('ozric');
    send({ type: 'endInteraction' });
    assert.equal(ui().interaction, null, 'Leaving the line does not open the shop');
});

test('the armorer gives one item per run, free, from an offer that only depends on the seed', () => {
    const { ui, talk, send, debug } = createGame({ seed: 'armory', profile: { crystals: 7 } });
    const { items } = debug().armory;
    assert.equal(new Set(items).size, 3);
    assert.deepEqual(plain(createGame({ seed: 'armory', profile: { crystals: 500 } }).debug().armory.items), plain(items));
    assert.ok(['b', 'c', 'd', 'e'].some(seed => String(createGame({ seed }).debug().armory.items) !== String(items)));

    assert.equal(talk('berta').dialogue, 'berta.offer');
    send({ type: 'continueInteraction' });
    assert.deepEqual(plain(ui().interaction.items), plain(items.map(id => ({ id }))));
    for (const index of [-1, 3, 0.5, NaN]) {
        send({ type: 'chooseArmoryItem', index });
    }
    assert.equal(ui().hud.items.length, 0);
    send({ type: 'chooseArmoryItem', index: 1 });
    assert.deepEqual(plain(ui().hud.items.map(({ id }) => id)), [items[1]]);
    assert.equal(ui().hud.crystals, 7, 'The item is free');
    assert.deepEqual([ui().interaction.dialogue, ui().interaction.service], ['berta.fitted', null]);
    send({ type: 'chooseArmoryItem', index: 2 });
    assert.equal(ui().hud.items.length, 1, 'A single item per run');
    assert.equal(debug().armory.hasChosen, true);
    send({ type: 'continueInteraction' });
    assert.equal(ui().interaction, null);
    assert.equal(talk('berta').dialogue, 'berta.fitted');
});

test('the armorer replaces an item already held by the next one of the offer', () => {
    const { ui, talk, send, debug } = createGame({ seed: 'armory' });
    const [first, second, third] = debug().armory.items;
    send({ type: 'debugGiveItem', item: first });
    const { items } = debug().armory;
    assert.deepEqual(plain(items.slice(0, 2)), [second, third]);
    assert.equal(new Set([first, ...items]).size, 4);
    talk('berta');
    send({ type: 'continueInteraction' });
    send({ type: 'chooseArmoryItem', index: 0 });
    assert.deepEqual(plain(ui().hud.items.map(({ id }) => id)), [first, second]);
});

test('a villager stops the player but not the shots, and its label follows it on screen', t => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    scene.useRightHandedSystem = true;
    scene.collisionsEnabled = true;
    const camera = new UniversalCamera('camera', new Vector3(0, 250, -170), scene);
    camera.maxZ = 500;
    camera.setTarget(Vector3.Zero());
    const { NpcView } = loadTypeScript('../src/game/rendering/characters/npc-view.ts', {
        '../assets/assets': { AssetManager: { getNpcAsset: () => ({ mesh: MeshBuilder.CreateBox('model', { size: 2 }, scene), scale: 13, animations: {} }) } },
        '../lighting/lighting': { LightingManager: { getInstance: () => ({ shadowGenerator: { addShadowCaster() {} } }) } },
    });
    const { getWorldAnchors } = loadTypeScript('../src/game/rendering/ui/world-anchors.ts');
    const npcs = [new NpcView('fred', { x: 0, y: 0, z: 0 }), new NpcView('pip', { x: 0, y: 0, z: -2000 }), new NpcView('rusty', { x: 50, y: 0, z: 0 })];
    scene.meshes.find(mesh => mesh.name === 'model').position.y = -250;
    scene.render();

    const anchors = getWorldAnchors(npcs, camera);
    assert.deepEqual(plain(anchors.map(({ npc }) => npc)), ['fred', 'rusty'], 'Out of the view, there is no label');
    assert.ok(Math.abs(anchors[0].x - 0.5) < 1e-6 && anchors[0].y < 0.5 && anchors[0].y > 0.2);
    assert.ok(anchors[1].x < 0.5, 'The left of the screen is +x');

    const player = MeshBuilder.CreateBox('player', { size: 1 }, scene);
    player.position.set(0, 0, -40);
    player.ellipsoid = new Vector3(3, 10, 3);
    player.ellipsoidOffset = new Vector3(0, 5, 0);
    for (let step = 0; step < 60; step++) {
        player.computeWorldMatrix(true);
        player.moveWithCollisions(new Vector3(0, 0, 1));
    }
    assert.ok(player.position.z < -8 && player.position.z > -14, `The player stops at the villager: ${player.position.z}`);
    assert.ok(scene.meshes.filter(({ name }) => name.includes('npc')).every(({ isPickable }) => !isPickable));
    npcs.forEach(npc => npc.dispose());
    assert.equal(scene.meshes.some(({ name }) => name.includes('npc')), false);
});
