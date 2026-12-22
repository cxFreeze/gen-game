import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';
import { createModelShapes } from './model-shapes.mjs';

const frame = 16;
const shapes = createModelShapes();
const maxProjectiles = 300;

/** A whole game, next to the lair, with bodies that never collide. */
function createLair({ seed = 'boss', profile = {} } = {}) {
    const modules = new Map();
    const load = path => loadTypeScript(`../src/game/${path}.ts`, {}, { Date }, modules);
    load('math/random').Random.setSeed(seed);
    const { Game, createPlayerProfile } = load('gameplay/game');
    const { worldConfig: { lair } } = load('gameplay/world/world-config');
    const { bossConfig } = load('gameplay/enemies/boss/boss-config');
    const createBody = (name, position) => {
        const body = {
            name, position: { ...position }, rotation: 0, aimDirection: 0,
            translate: (x, z) => body.position = { x: body.position.x + x, y: 0, z: body.position.z + z },
            setPosition: next => body.position = { ...next },
            hasLineOfSight: () => false, isOverlappingEnemy: () => false, setPassingThroughEnemies() {},
            present: state => body.state = state,
            showDamage() {}, showRecovery() {}, showDeath() {}, setAirborne() {}, showSplash() {}, dispose() {},
        };
        return body;
    };
    const view = {
        worldAssetShapes: shapes,
        walls: [],
        projectiles: [],
        createPlayer: position => view.player = createBody('player', position),
        createEnemy: (name, appearance, position) => createBody(name, position),
        createBoss: (radius, position) => view.boss = createBody('char-king-blob', position),
        createArenaWall(center, radius) {
            const wall = { radius, isUp: true, lower: () => wall.isUp = false, dispose() {} };
            view.walls.push(wall);
            return wall;
        },
        createProjectile(id, infos) {
            const body = {
                infos, position: { ...infos.shooterPosition }, obstacleDistance: Infinity,
                setPosition: next => body.position = next, showImpact() {}, dispose() {},
            };
            view.projectiles.push(body);
            return body;
        },
        createPickup: () => ({ present() {}, showCollection() {}, dispose() {} }),
        createNpc: () => ({ rotation: 0, dispose() {} }),
        createChest: () => ({ open() {}, dispose() {} }),
        isEnemySpaceAvailable: () => true,
        initializeWorld() {}, loadChunk() {},
        unloadChunk: (_chunk, onUnloaded, shouldUnload) => shouldUnload() && onUnloaded(),
    };
    const game = new Game(view, { ...createPlayerProfile(), hasSeenIntro: true, ...profile });
    game.onLoaded();
    const send = command => game.send(command);
    const debug = () => game.getDebugSnapshot();
    const session = {
        game, view, bossConfig, send, debug,
        boss: () => debug().boss,
        lairPlace: () => debug().places.find(({ kind }) => kind === 'lair'),
        play(duration, onFrame = () => {}, commands = {}) {
            for (let elapsed = 0; elapsed < duration; elapsed += frame) {
                onFrame(game.update({ aimDirection: 0, ...commands }, frame));
            }
        },
        /** Position relative to the center of the lair. */
        goTo(x, y) {
            send({ type: 'debugTeleport', x: lair.x + x, y: lair.y + y });
        },
        playerDistance: () => Math.hypot(view.player.position.x - lair.x, view.player.position.z - lair.y),
        bossDistance: ({ x, y }) => Math.hypot(x - lair.x, y - lair.y),
        /** Fights at once, the player out of reach of the body. */
        startFight() {
            send({ type: 'debugSetInvincible', isInvincible: true });
            session.goTo(150, 0);
            // The chunk of the lair has to load first.
            for (let index = 0; index < 1000 && session.boss().state === 'asleep'; index++) {
                session.play(frame);
            }
            assert.equal(session.boss().state, 'fighting');
        },
        /** The attacks of this duration, in order. */
        recordAttacks(duration, onFrame) {
            const attacks = [];
            let previous = null;
            session.play(duration, () => {
                onFrame();
                const { attack } = session.boss();
                if (attack && !previous) {
                    attacks.push(attack.kind);
                }
                previous = attack;
            });
            return attacks;
        },
    };
    return session;
}

test('the boss sleeps, untouchable, until the player is close to the center of the lair', () => {
    const { play, goTo, boss, view, game, bossConfig } = createLair();
    goTo(190, 0);
    play(3000, undefined, { isFiring: true, aimDirection: -Math.PI / 2 });
    assert.ok(view.projectiles.some(({ infos }) => infos.faction === 'player'));
    assert.deepEqual([boss().state, boss().health, view.walls.length], ['asleep', bossConfig.health, 0]);
    assert.equal(game.getUiSnapshot().hud.boss, null);
    goTo(175, 0);
    play(frame);
    assert.deepEqual([boss().state, view.walls.length, view.walls[0].isUp], ['fighting', 1, true]);
    assert.equal(game.getUiSnapshot().hud.boss.healthRatio, 1);
});

test('the player cannot leave the arena before the end of the fight, not even by rolling', () => {
    const { startFight, play, playerDistance, send, bossConfig, view } = createLair();
    startFight();
    for (const keys of [{ leftPressed: true }, { leftPressed: true, forwardPressed: true }, { backwardsPressed: true }, { rightPressed: true }]) {
        const commands = { leftPressed: false, rightPressed: false, forwardPressed: false, backwardsPressed: false, ...keys, rollPressed: true };
        play(5000, () => assert.ok(playerDistance() < bossConfig.arena.wallRadius, `out at ${playerDistance()}`), commands);
        assert.ok(playerDistance() > 180, 'The player reached the wall');
    }
    send({ type: 'debugKillBoss' });
    play(frame);
    assert.equal(view.walls[0].isUp, false);
});

test('the phases change at 66% and 33% of the health, after a rest that clears the projectiles', () => {
    const { startFight, play, boss, send, debug, view } = createLair();
    startFight();
    send({ type: 'debugForceBossAttack', attack: 'ring' });
    play(2000);
    assert.ok(debug().player.projectiles.enemy > 0);
    send({ type: 'debugSetBossHealth', ratio: 0.67 });
    play(frame);
    assert.equal(boss().phase, 1);
    for (const [ratio, phase] of [[0.65, 2], [0.32, 3]]) {
        send({ type: 'debugSetBossHealth', ratio });
        // A jump ends first.
        for (let index = 0; index < 100 && boss().phase !== phase; index++) {
            play(frame);
        }
        assert.equal(boss().phase, phase);
        assert.equal(debug().player.projectiles.enemy, 0);
        const { length } = view.projectiles;
        play(900, () => assert.equal(boss().attack, null));
        assert.equal(view.projectiles.length, length, 'Nothing is fired during the change');
        play(3000);
        assert.ok(view.projectiles.length > length);
    }
});

test('an attack never comes twice in a row, and each phase has its own', () => {
    const expected = { 1: ['fan', 'ring', 'slam'], 2: ['fan', 'ring', 'slam', 'spiral', 'summon'], 3: ['fan', 'rain', 'ring', 'slam', 'spiral', 'summon'] };
    for (const [phase, ratio] of [[1, 1], [2, 0.5], [3, 0.2]]) {
        const { startFight, recordAttacks, send } = createLair();
        startFight();
        send({ type: 'debugSetBossHealth', ratio });
        // Leaves room for other servants.
        const attacks = recordAttacks(120000, () => send({ type: 'debugKillEnemies', radius: 500 }));
        attacks.forEach((attack, index) => assert.notEqual(attack, attacks[index + 1], `phase ${phase}`));
        assert.deepEqual([...new Set(attacks)].sort(), expected[phase]);
    }
});

test('a forced attack is the next one, whatever the phase, the attack in progress and a change of phase', () => {
    for (const ratio of [1, 0.5, 0.2]) {
        const { startFight, play, boss, send, recordAttacks } = createLair();
        startFight();
        send({ type: 'debugSetBossHealth', ratio });
        play(1500);
        const waitFor = attack => {
            for (let elapsed = 0; elapsed < 30000 && boss().attack?.kind !== attack; elapsed += frame) {
                play(frame);
            }
            assert.equal(boss().attack?.kind, attack);
        };
        send({ type: 'debugForceBossAttack', attack: 'fan' });
        waitFor('fan');
        play(300);
        send({ type: 'debugForceBossAttack', attack: 'spiral' });
        assert.equal(recordAttacks(7000, () => {})[1], 'spiral', `from ${ratio} of the health`);
    }

    const { startFight, play, boss, send, recordAttacks } = createLair();
    startFight();
    send({ type: 'debugForceBossAttack', attack: 'spiral' });
    while (boss().attack?.kind !== 'spiral') {
        play(frame);
    }
    send({ type: 'debugSetBossHealth', ratio: 0.5 });
    play(frame);
    assert.deepEqual([boss().phase, boss().attack], [2, null]);
    assert.equal(recordAttacks(3000, () => {})[0], 'spiral', 'Cut by the change of phase, it starts again');
});

test('a landing of the boss and the hits of the player are reported for the camera, once each', () => {
    const { startFight, play, send, boss } = createLair();
    startFight();
    send({ type: 'debugForceBossAttack', attack: 'slam' });
    const impacts = [];
    play(3000, frame => impacts.push(...frame.impacts));
    assert.deepEqual(impacts, ['slam']);
    assert.equal(boss().state, 'fighting');
    send({ type: 'debugSetInvincible', isInvincible: false });
    send({ type: 'debugAddShield', points: 40 });
    send({ type: 'debugDamagePlayer', damage: 5 });
    send({ type: 'debugDamagePlayer', damage: 5 });
    impacts.length = 0;
    play(frame, ({ impacts: latest }) => impacts.push(...latest));
    assert.deepEqual(impacts, ['player-hit'], 'The shield does not hide a hit, the protection that follows prevents the second one');
});

test('every attack is announced before anything is fired', () => {
    for (const attack of ['ring', 'fan', 'slam', 'spiral']) {
        const { startFight, play, boss, send, view, debug } = createLair();
        startFight();
        send({ type: 'debugForceBossAttack', attack });
        let announced = 0;
        play(4000, () => {
            if (debug().player.projectiles.enemy === 0 && boss().attack?.step === 'announce') {
                announced += frame;
            }
            else if (view.projectiles.length > 0 && announced > 0) {
                assert.ok(announced >= 480, `${attack} is announced for ${announced} ms`);
                announced = -Infinity;
            }
        });
        assert.equal(announced, -Infinity, `${attack} fires`);
    }
});

test('the boss lands inside the arena and hits only the player who stayed on the mark', () => {
    const { startFight, play, boss, send, goTo, bossDistance, bossConfig } = createLair();
    startFight();
    goTo(195, 0);
    send({ type: 'debugForceBossAttack', attack: 'slam' });
    let wasAirborne = false;
    play(3000, () => {
        const { isAirborne } = boss();
        if (wasAirborne && !isAirborne) {
            assert.ok(bossDistance(boss()) + bossConfig.hitRadius < bossConfig.arena.wallRadius);
        }
        wasAirborne = isAirborne;
    });
    assert.ok(bossDistance(boss()) > 100, 'It jumped to the player');
    for (const [hasMoved, damage] of [[true, 0], [false, bossConfig.contactDamage]]) {
        const lair = createLair();
        lair.startFight();
        lair.send({ type: 'debugForceBossAttack', attack: 'slam' });
        while (!lair.boss().isAirborne) {
            lair.play(frame);
        }
        if (hasMoved) {
            lair.goTo(0, 150);
        }
        lair.send({ type: 'debugSetInvincible', isInvincible: false });
        while (lair.boss().isAirborne) {
            lair.play(frame);
        }
        const { health, maxHealth } = lair.debug().player;
        assert.equal(maxHealth - health, damage);
    }
});

test('the rain hurts under its drops, after their announcement', () => {
    const { startFight, play, send, debug, boss } = createLair();
    startFight();
    send({ type: 'debugSetBossHealth', ratio: 0.2 });
    play(frame);
    send({ type: 'debugForceBossAttack', attack: 'rain' });
    while (boss().attack?.kind !== 'rain') {
        play(frame);
    }
    send({ type: 'debugSetInvincible', isInvincible: false });
    const { health } = debug().player;
    play(800);
    assert.equal(debug().player.health, health);
    play(200);
    assert.equal(debug().player.health, health - 5);
});

test('there are never more than six servants, and they leave no crystals', () => {
    const { startFight, play, send, boss, debug, bossDistance, bossConfig } = createLair();
    startFight();
    for (let attack = 0; attack < 4; attack++) {
        send({ type: 'debugForceBossAttack', attack: 'summon' });
        play(5000, () => {
            assert.ok(boss().servantCount <= 6);
            debug().enemies.forEach(enemy => assert.ok(bossDistance(enemy) < bossConfig.arena.wallRadius, 'Servants stay in the arena'));
        });
    }
    assert.equal(boss().servantCount, 6);
    assert.ok(debug().enemies.every(({ type }) => type === 'hopper' || type === 'blob'));
    send({ type: 'debugKillEnemies', radius: 500 });
    play(frame);
    assert.equal(debug().pickups.filter(({ kind }) => kind.startsWith('crystal')).length, 0);
});

test('after 150 s of fight, the boss is enraged and rests less', () => {
    const measureRest = fightTime => {
        const { startFight, play, send, boss } = createLair();
        startFight();
        send({ type: 'debugAdvanceBossFight', duration: fightTime });
        const rests = [];
        let rest = null;
        play(20000, () => {
            if (boss().attack) {
                if (rest !== null) {
                    rests.push(rest);
                }
                rest = 0;
            }
            else if (rest !== null) {
                rest += frame;
            }
        });
        return { isEnraged: boss().isEnraged, rest: Math.max(...rests) };
    };
    const calm = measureRest(0);
    const enraged = measureRest(150000);
    assert.deepEqual([calm.isEnraged, enraged.isEnraged], [false, true]);
    assert.ok(Math.abs(calm.rest - 1200) <= 2 * frame, `${calm.rest}`);
    assert.ok(Math.abs(enraged.rest - 840) <= 2 * frame, `${enraged.rest}`);
    const { startFight, play, send, boss } = createLair();
    startFight();
    send({ type: 'debugAdvanceBossFight', duration: 149000 });
    play(500);
    assert.equal(boss().isEnraged, false);
    play(1000);
    assert.equal(boss().isEnraged, true);
});

test('the boss takes half of burn and poison, slows down less and never freezes', () => {
    const { StatusEffects } = loadTypeScript('../src/game/gameplay/combat/status-effects.ts');
    const { bossConfig } = loadTypeScript('../src/game/gameplay/enemies/boss/boss-config.ts');
    const [usual, boss] = [new StatusEffects(), new StatusEffects(bossConfig.resistance)];
    const total = effects => Array.from({ length: 8 }, () => effects.update(500)).reduce((sum, damage) => sum + damage, 0);
    for (const effects of [usual, boss]) {
        effects.apply({ burn: 2, poison: 2 });
    }
    assert.equal(total(boss), total(usual) / 2);
    for (let hit = 0; hit < 10; hit++) {
        boss.apply({ frost: 1 });
    }
    assert.equal(boss.getState().isFrozen, false);
    assert.equal(boss.speedMultiplier, 0.85);
});

test('the projectiles in flight stay under the limit in the densest phase', () => {
    const { startFight, play, send, debug, boss } = createLair();
    startFight();
    send({ type: 'debugSetBossHealth', ratio: 0.3 });
    play(2500);
    let most = 0;
    for (const attack of ['slam', 'spiral', 'ring', 'spiral', 'slam', 'spiral']) {
        send({ type: 'debugForceBossAttack', attack });
        play(6000, () => most = Math.max(most, debug().player.projectiles.enemy));
    }
    assert.ok(boss().servantCount <= 6);
    assert.ok(most > 60 && most < maxProjectiles / 2, `${most} projectiles`);
});

test('the death of the boss opens the arena and leaves a chest, whose opening wins the run', () => {
    const { game, startFight, play, send, debug, boss, lairPlace, view, goTo, playerDistance } = createLair({ profile: { victories: 2, bestVictoryTimeMs: 1e9 } });
    startFight();
    send({ type: 'debugForceBossAttack', attack: 'summon' });
    play(4000);
    game.takeEvents();
    assert.deepEqual([lairPlace().status, lairPlace().remainingEnemies], ['occupied', 1]);
    send({ type: 'debugSetBossHealth', health: 1 });
    goTo(boss().x + 7500 + 50, boss().y);
    send({ type: 'debugKillBoss' });
    play(frame);
    assert.deepEqual([boss().state, boss().health, boss().servantCount], ['dead', 0, 0]);
    assert.equal(debug().player.projectiles.enemy, 0);
    assert.deepEqual([lairPlace().status, lairPlace().remainingEnemies], ['cleared', 0]);
    const events = game.takeEvents();
    assert.deepEqual([...events].map(({ type }) => type).sort(), ['boss-defeated', 'place-cleared']);
    const { place } = events.find(({ type }) => type === 'place-cleared');
    assert.equal(place, 'lair');
    for (const language of ['en', 'fr']) {
        const dictionary = loadTypeScript(`../src/app/core/i18n/translations/${language}.ts`)[language];
        assert.ok(dictionary[`hud.placeCleared.${place}`], `The announcement exists in ${language}`);
    }
    assert.equal(view.walls[0].isUp, false);
    assert.equal(game.getUiSnapshot().hud.boss, null);
    assert.equal(debug().chests.filter(({ kind }) => kind === 'boss').length, 1);
    goTo(260, 0);
    play(500);
    assert.ok(playerDistance() > 250, 'The way out is open');
    assert.equal(game.getUiSnapshot().runState.status, 'playing');

    const { crystals } = game.getUiSnapshot().profile;
    goTo(0, 0);
    play(1000);
    const { profile } = game.getUiSnapshot();
    assert.equal(profile.victories, 3);
    assert.ok(profile.bestVictoryTimeMs > 4000 && profile.bestVictoryTimeMs < 60000);
    play(2500);
    assert.equal(game.getUiSnapshot().runState.status, 'victory');
    assert.equal(game.getUiSnapshot().profile.crystals, crystals + 150);
    assert.equal(game.getUiSnapshot().profile.victories, 3);
});

test('the crystals of the boss chest are given at its opening, so that leaving at once loses nothing', () => {
    const { game, startFight, play, send, goTo } = createLair({ profile: { crystals: 10 } });
    startFight();
    send({ type: 'debugKillBoss' });
    play(1000);
    const isOpen = () => game.getDebugSnapshot().chests.some(chest => chest.kind === 'boss' && chest.isOpen);
    goTo(0, 0);
    for (let index = 0; index < 100 && !isOpen(); index++) {
        play(frame);
    }
    assert.ok(isOpen());
    assert.equal(game.getUiSnapshot().profile.crystals, 160);
    assert.equal(game.getDebugSnapshot().run.crystalsEarned, 150);
    send({ type: 'abandonRun' });
    assert.equal(game.getUiSnapshot().profile.crystals, 160);
    play(3000);
    assert.equal(game.getUiSnapshot().profile.crystals, 160, 'The crystals that fly to the player are not counted twice');
});
