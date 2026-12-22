import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';
import { createModelShapes } from './model-shapes.mjs';

const frame = 16;
const shapes = createModelShapes();
const idle = { aimDirection: 0, forwardPressed: false, backwardsPressed: false, leftPressed: false, rightPressed: false };
const plain = value => JSON.parse(JSON.stringify(value));

const upgrades = { vitality: 12, power: 3, haste: 0, 'rapid-fire': 7, agility: 1, fortune: 0 };

/** A run in a world without collisions, away from the introduction of the mayor. */
function createRun(profile = {}) {
    const modules = new Map();
    const load = path => loadTypeScript(`../src/game/${path}.ts`, {}, { Date }, modules);
    load('math/random').Random.setSeed('run');
    const { Game, createPlayerProfile } = load('gameplay/game');
    const createBody = (name, position = { x: 0, y: 0, z: 0 }) => {
        const body = {
            name, position: { ...position }, rotation: 0, obstacleDistance: Infinity,
            translate: (x, z) => body.position = { x: body.position.x + x, y: 0, z: body.position.z + z },
            setPosition: next => body.position = { ...next },
            hasLineOfSight: () => false, isOverlappingEnemy: () => false, setPassingThroughEnemies() {}, present() {},
            showDamage() {}, showRecovery() {}, showDeath() {}, showImpact() {}, setAirborne() {}, showSplash() {}, showCollection() {}, open() {}, dispose() {},
        };
        return body;
    };
    const game = new Game({
        worldAssetShapes: shapes,
        createPlayer: position => createBody('player', position),
        createEnemy: (name, _appearance, position) => createBody(name, position),
        createBoss: (_radius, position) => createBody('boss', position),
        createArenaWall: () => ({ lower() {}, dispose() {} }),
        createProjectile: (id, { shooterPosition }) => createBody(id, shooterPosition),
        createPickup: () => createBody('pickup'),
        createNpc: () => createBody('npc'),
        createChest: () => createBody('chest'),
        isEnemySpaceAvailable: () => true,
        initializeWorld() {}, loadChunk() {},
        unloadChunk: (_chunk, onUnloaded, shouldUnload) => shouldUnload() && onUnloaded(),
    }, { ...createPlayerProfile(), hasSeenIntro: true, ...profile });
    game.onLoaded();
    return {
        send: command => game.send(command),
        play(duration, commands = {}) {
            for (let elapsed = 0; elapsed < duration; elapsed += frame) {
                game.update({ ...idle, ...commands }, frame);
            }
        },
        update: deltaTime => game.update(idle, deltaTime),
        ui: () => plain(game.getUiSnapshot()),
        debug: () => plain(game.getDebugSnapshot()),
    };
}

test('a death keeps the crystals and the upgrades, loses the items and brings the next day', () => {
    const { send, play, ui } = createRun({ crystals: 40, upgrades, day: 3 });
    send({ type: 'debugGiveItem', item: 'heavy-slugs' });
    play(500);
    assert.deepEqual(ui().runState, { status: 'playing', summary: null });
    send({ type: 'debugDamagePlayer', damage: 1000 });
    play(frame);
    assert.equal(ui().hud.health, 0);
    assert.equal(ui().profile.day, 4, 'Saved without waiting for the end screen');
    play(1100);
    assert.equal(ui().runState.status, 'playing', 'The cloud of the duck fades first');
    play(200);
    const { runState: { status, summary }, profile } = ui();
    assert.equal(status, 'dead');
    assert.equal(summary.day, 3);
    assert.deepEqual(summary.items.map(({ id }) => id), ['heavy-slugs']);
    assert.deepEqual([profile.crystals, profile.upgrades, profile.victories, profile.bestVictoryTimeMs], [40, upgrades, 0, null]);

    const next = createRun(profile).ui();
    assert.deepEqual([next.hud.items, next.hud.crystals, next.profile.day, next.runState.status], [[], 40, 4, 'playing']);
});

test('abandoning a run counts as a death, at once', () => {
    const { send, play, ui } = createRun({ crystals: 40, upgrades, day: 3 });
    send({ type: 'debugGiveItem', item: 'heavy-slugs' });
    play(500);
    send({ type: 'abandonRun' });
    const { runState, profile } = ui();
    assert.equal(runState.status, 'dead');
    assert.deepEqual([profile.day, profile.crystals, profile.upgrades, profile.victories], [4, 40, upgrades, 0]);
    assert.deepEqual(createRun(profile).ui().hud.items, []);
});

test('a run only ends once, whatever happens after its end', () => {
    const ends = ['abandonRun', 'debugKillPlayer', 'debugWinRun'];
    for (const [index, first] of ends.entries()) {
        const { send, play, ui } = createRun({ day: 5 });
        send({ type: first });
        play(frame);
        ends.forEach(type => send({ type }));
        play(3000);
        ends.forEach(type => send({ type }));
        play(3000);
        const { runState, profile } = ui();
        assert.equal(profile.day, 6, first);
        assert.equal(profile.victories, index === 2 ? 1 : 0, first);
        assert.equal(runState.status, index === 2 ? 'victory' : 'dead', first);
    }
});

test('a victory is saved once, with the best time', () => {
    const win = bestVictoryTimeMs => {
        const { send, play, ui } = createRun({ day: 2, victories: 1, bestVictoryTimeMs });
        play(4000);
        send({ type: 'debugWinRun' });
        play(1900);
        assert.equal(ui().runState.status, 'playing');
        play(200);
        return ui();
    };
    for (const [best, expected] of [[null, 4000], [9000, 4000], [4000, 4000], [1000, 1000]]) {
        const { runState, profile } = win(best);
        assert.equal(runState.status, 'victory');
        assert.equal(runState.summary.duration, 4000, 'The time stops with the victory');
        assert.deepEqual([profile.victories, profile.day, profile.bestVictoryTimeMs], [2, 3, expected]);
        assert.equal(runState.summary.isNewRecord, best === null || best > 4000, `best time before: ${best}`);
    }
});

test('the summary counts the time played, the enemies, the places and the crystals of the run', () => {
    const { send, play, update, ui, debug } = createRun({ crystals: 100, totalEnemiesDefeated: 10 });
    send({ type: 'debugSetInvincible', isInvincible: true });
    send({ type: 'debugTeleportToPlace', place: 'camp' });
    const countCamp = () => debug().places.filter(({ kind, status }) => kind === 'camp' && status === 'cleared').length;
    for (let index = 0; index < 200 && debug().enemies.length === 0; index++) {
        play(frame);
    }
    const count = debug().enemies.length;
    assert.ok(count > 0);
    send({ type: 'debugKillEnemies', radius: 100000 });
    play(frame);
    assert.equal(debug().run.enemiesDefeated, count);
    assert.equal(countCamp(), 1);
    assert.equal(debug().run.placesCleared, 1);

    send({ type: 'debugSpawnEnemyNearPlayer', enemy: 'blob', distance: 100 });
    send({ type: 'debugRemoveEnemies' });
    send({ type: 'debugSpawnPickup', pickup: 'crystal-5', distance: 0 });
    play(3000);
    const { crystals } = ui().profile;
    assert.ok(crystals >= 105);
    send({ type: 'debugAddCrystals', amount: 1000 });
    assert.equal(debug().run.crystalsEarned, crystals - 100, 'Only the crystals picked up');

    const { duration } = debug().run;
    update(3600000);
    assert.equal(debug().run.duration, duration + 1000, 'The time of a hidden tab is not play');
    send({ type: 'abandonRun' });
    const { runState: { summary }, profile } = ui();
    assert.deepEqual(summary, {
        day: 1, duration: duration + 1000, enemiesDefeated: count, placesCleared: 1, crystalsEarned: crystals - 100, isNewRecord: false, items: [],
    });
    assert.equal(profile.totalEnemiesDefeated, 10 + count);
});

test('the boss counts among the defeated enemies, and its lair among the cleared places', () => {
    const { send, play, debug } = createRun();
    send({ type: 'debugKillBoss' });
    play(frame);
    const { enemiesDefeated, placesCleared } = debug().run;
    assert.deepEqual([enemiesDefeated, placesCleared], [1, 1]);
});

test('the controls stay on screen until the player has moved, fired and rolled', () => {
    const { send, play, ui } = createRun();
    const isVisible = () => ui().hud.isControlsHintVisible;
    send({ type: 'debugTeleport', x: 7000, y: 0 });
    play(frame);
    assert.equal(isVisible(), true);
    play(frame, { rollPressed: true });
    play(1000);
    play(frame, { isFiring: true });
    assert.equal(isVisible(), true, 'A roll is not a walk');
    play(frame, { forwardPressed: true });
    assert.equal(isVisible(), false);
});
