import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';

const { Character } = loadTypeScript('../src/game/gameplay/characters/character.ts', {}, { Date });
const { Player } = loadTypeScript('../src/game/gameplay/player/player.ts', {}, { Date });
const { EnemySystem } = loadTypeScript('../src/game/gameplay/enemies/enemy-system.ts', {}, { Date });
const { ProjectileSystem } = loadTypeScript('../src/game/gameplay/projectiles/projectile-system.ts', {}, { Date });
const { World } = loadTypeScript('../src/game/gameplay/world/world.ts');
const { EncounterSystem } = loadTypeScript('../src/game/gameplay/world/encounter-system.ts');
const { Game } = loadTypeScript('../src/game/gameplay/game.ts', {}, { Date });
const { createPlayerProfile } = loadTypeScript('../src/game/gameplay/progression/player-profile.ts');
const { worldConfig } = loadTypeScript('../src/game/gameplay/world/world-config.ts');
const { playerConfig } = loadTypeScript('../src/game/gameplay/player/player-config.ts');

function createBody(name = 'player') {
    const body = {
        name,
        position: { x: 0, y: 0, z: 0 },
        rotation: 0,
        disposeCount: 0,
        deathCount: 0,
        presentations: [],
        damagePresentations: [],
        translate(x, z) {
            body.position = { x: body.position.x + x, y: body.position.y, z: body.position.z + z };
        },
        setPosition(position) {
            body.position = { ...position };
        },
        isOverlapping: false,
        isPassingThroughEnemies: false,
        setPassingThroughEnemies(isPassing) {
            body.isPassingThroughEnemies = isPassing;
        },
        isOverlappingEnemy: () => body.isOverlapping,
        hasLineOfSight: () => true,
        present(state) {
            body.presentations.push(state);
        },
        showDamage(previousHealth, currentHealth, maxHealth) {
            body.damagePresentations.push({ previousHealth, currentHealth, maxHealth });
        },
        showRecovery() {},
        showDeath() {
            body.deathCount++;
        },
        dispose() {
            body.disposeCount++;
        },
    };
    return body;
}

const enemyIdentity = { faction: 'enemy', hitRadius: 6 };

/** A projectile that flies over a position. */
function createShot(faction, damage, { x, z } = { x: 0, z: 0 }) {
    return { faction, damage, radius: 2, hitTargets: new Set(), previousPosition: { x: x - 20, y: 0, z }, position: { x: x + 20, y: 0, z } };
}

class RecordedProjectiles {
    shots = [];

    getTime() {
        return Date.now();
    }

    createProjectile(infos, owner) {
        this.shots.push({ infos, owner });
    }
}

test('damage presentation receives health before and after actual damage, including a lethal hit', () => {
    const body = createBody('enemy');
    const character = new Character(body, () => ({ ...playerConfig.stats, health: 100 }), new RecordedProjectiles(), enemyIdentity);
    character.takeDamage(25);
    character.takeDamage(0);
    character.heal(10);
    character.takeDamage(5);
    character.takeDamage(1000);
    character.takeDamage(1);
    assert.deepEqual(body.damagePresentations, [
        { previousHealth: 100, currentHealth: 75, maxHealth: 100 },
        { previousHealth: 85, currentHealth: 80, maxHealth: 100 },
        { previousHealth: 80, currentHealth: 0, maxHealth: 100 },
    ]);
    assert.equal(body.deathCount, 1);

    const disposedBody = createBody('disposed');
    const disposedCharacter = new Character(disposedBody, () => playerConfig.stats, new RecordedProjectiles(), enemyIdentity);
    disposedCharacter.dispose();
    disposedCharacter.takeDamage(10);
    assert.equal(disposedBody.damagePresentations.length, 0);
});

class TestGameView {
    enemyBodies = [];
    projectileBodies = [];
    hasSpace = true;
    worldAssetShapes = {
        getVariantCount: () => 1,
        getShape: () => ({ minX: -1, maxX: 1, minZ: -1, maxZ: 1, height: 2, isSolid: true }),
    };

    constructor(playerBody = createBody()) {
        this.playerBody = playerBody;
    }

    createPlayer(position) {
        this.playerBody.setPosition(position);
        return this.playerBody;
    }

    createNpc(id, position) {
        return { rotation: 0, position, dispose() {} };
    }

    createEnemy(name, appearance, position) {
        const body = createBody(name);
        body.setPosition(position);
        this.enemyBodies.push(body);
        return body;
    }

    createProjectile() {
        const body = {
            position: { ...this.playerBody.position },
            obstacleDistance: Infinity,
            impacts: 0,
            disposals: 0,
            setPosition(position) {
                this.position = position;
            },
            showImpact() {
                this.impacts++;
            },
            dispose() {
                this.disposals++;
            },
        };
        this.projectileBodies.push(body);
        return body;
    }

    isEnemySpaceAvailable() {
        return this.hasSpace;
    }
    initializeWorld() {}
    loadChunk() {}
    unloadChunk(chunk, onUnloaded, shouldUnload) {
        if (shouldUnload()) {
            onUnloaded();
        }
    }
}

test('projectile hits trigger character damage feedback independently of projectile impact', () => {
    const body = createBody('enemy');
    const projectileBody = {
        position: { x: 1, y: 2, z: 3 },
        obstacleDistance: Infinity,
        setPosition(position) {
            this.position = position;
        },
        dispose() {},
        impacts: 0,
        showImpact() {
            this.impacts++;
        },
    };
    const projectiles = new ProjectileSystem({ createProjectile: () => projectileBody });
    const projectile = projectiles.createProjectile({
        faction: 'player', shooterPosition: { x: 0, y: 0, z: 0 }, damage: 5, radius: 2, speed: 1, range: 100, direction: 0,
    }, 'player');
    const character = new Character(body, () => ({ ...playerConfig.stats, health: 100 }), projectiles, enemyIdentity);
    projectile.update(100);
    assert.equal(character.checkDamageCollisions(projectile), true);
    assert.deepEqual(body.damagePresentations, [{ previousHealth: 100, currentHealth: 95, maxHealth: 100 }]);
    assert.equal(projectileBody.impacts, 0);
    projectile.destroy();
    assert.equal(projectileBody.impacts, 1, 'The projectile keeps its own impact feedback');
    projectiles.dispose();
    character.dispose();
});

test('character slides along a collision and restores a position rejected by gameplay', () => {
    const body = createBody();
    body.translate = (x, z) => {
        if (x === 0 || z === 0) {
            body.position = { x: body.position.x + x, y: 0, z: body.position.z + z };
        }
    };
    const character = new Character(body, () => playerConfig.stats, new RecordedProjectiles(), enemyIdentity);
    character.moveBy(10, 10);
    assert.equal(character.position.x, 10);
    assert.equal(character.position.z, 0);
    character.moveBy(10, 0, () => false);
    assert.equal(character.position.x, 10);
    character.takeDamage(100);
    character.die();
    character.dispose();
    character.moveBy(10, 0);
    assert.equal(character.isDead, true);
    assert.equal(character.position.x, 10);
    assert.equal(body.deathCount, 1);
    assert.equal(body.disposeCount, 0);
});

test('player owns movement, firing cooldowns, and immunity to its own projectiles', context => {
    let now = 1000;
    context.mock.method(Date, 'now', () => now);
    const body = createBody();
    const projectiles = new RecordedProjectiles();
    const { shots } = projectiles;
    const player = new Player(body, projectiles);
    const commands = { forwardPressed: true, backwardsPressed: false, leftPressed: false, rightPressed: false, aimDirection: Math.PI / 2, isFiring: true };
    player.rotation = Math.PI / 4;
    player.update(commands, 1000);
    assert.equal(player.position.z, 85 * playerConfig.stats.firingSpeed, 'Firing slows the player down');
    assert.equal(body.presentations[0].hasMoved, true);
    assert.equal(shots.length, 1);
    now = 1200;
    player.update({ ...commands, forwardPressed: false }, 100);
    assert.equal(shots.length, 1);
    now = 1501;
    player.update({ ...commands, forwardPressed: false }, 100);
    assert.equal(shots.length, 2);
    assert.equal(shots[0].owner, 'player');
    assert.equal(player.checkDamageCollisions(createShot('player', 100, player.position)), false);
    assert.equal(player.health, playerConfig.stats.health);
    assert.equal(player.checkDamageCollisions(createShot('enemy', 100, player.position)), true);
    assert.equal(player.isDead, true);
    now = 2500;
    player.update(commands, 1000);
    assert.equal(shots.length, 2);
    assert.equal(body.deathCount, 1);
    assert.equal(body.disposeCount, 0);
});

test('death is presented once while ordinary disposal skips the death transition', () => {
    const projectiles = new RecordedProjectiles();
    for (const shouldTakeDamage of [false, true]) {
        const body = createBody('enemy');
        const character = new Character(body, () => playerConfig.stats, projectiles, enemyIdentity);
        if (shouldTakeDamage) {
            character.takeDamage(character.maxHealth);
        }
        else {
            character.die();
        }
        character.die();
        character.takeDamage(1);
        character.dispose();
        character.moveBy(10, 10);
        assert.equal(character.isDead, true);
        assert.equal(character.isDisposed, true);
        assert.equal(character.tryFire(), false);
        assert.equal(body.deathCount, 1);
        assert.equal(body.disposeCount, 0);
        assert.deepEqual(body.position, { x: 0, y: 0, z: 0 });
    }
    const body = createBody();
    const character = new Character(body, () => playerConfig.stats, projectiles, enemyIdentity);
    character.dispose();
    character.dispose();
    assert.equal(body.disposeCount, 1);
    assert.equal(body.deathCount, 0);
});

test('reloading a chunk does not create a model or replay death for a defeated enemy', () => {
    const view = new TestGameView();
    const manager = new EnemySystem({ position: { x: 0, y: 0, z: 0 }, isDead: false }, new RecordedProjectiles(), view);
    const spawn = { type: 'blob', position: { x: 0, y: 0, z: 0 }, chunk: 'chunk', slot: 'blob/1' };
    manager.spawnEnemy(spawn);
    assert.equal(view.enemyBodies.length, 1);
    manager.checkDamageCollisions(createShot('player', 10000));
    assert.equal(view.enemyBodies[0].deathCount, 1);
    manager.deleteEnemyChunk('chunk');
    assert.equal(manager.spawnEnemy(spawn), true);
    assert.equal(view.enemyBodies.length, 1);
    assert.equal(view.enemyBodies[0].deathCount, 1);
    manager.dispose();
});

test('projectile system updates adjacent expired projectiles and never skips one', () => {
    const view = new TestGameView();
    const manager = new ProjectileSystem(view);
    const infos = { faction: 'enemy', shooterPosition: { x: 0, y: 0, z: 0 }, speed: 1, direction: 0, damage: 1, radius: 1, range: 1 };
    const first = manager.createProjectile(infos, 'enemy');
    const second = manager.createProjectile(infos, 'enemy');
    const noHit = { checkDamageCollisions: () => false };
    manager.update(noHit, noHit, 100);
    assert.equal(first.isDestroyed, true);
    assert.equal(second.isDestroyed, true);
    assert.equal(view.projectileBodies.reduce((total, body) => total + body.impacts, 0), 0, 'A projectile vanishes at the end of its range');
    manager.dispose();
    assert.equal(view.projectileBodies.reduce((total, body) => total + body.disposals, 0), 2);
});

test('a projectile shows an impact against an obstacle and on a character', () => {
    const infos = { faction: 'enemy', shooterPosition: { x: 0, y: 0, z: 0 }, speed: 1, direction: 0, damage: 1, radius: 1, range: 50 };
    const cases = [
        { obstacleDistance: 2, hasHit: false, impacts: 1 },
        { obstacleDistance: Infinity, hasHit: true, impacts: 1 },
        { obstacleDistance: 60, hasHit: false, impacts: 0 },
    ];
    for (const { obstacleDistance, hasHit, impacts } of cases) {
        const view = new TestGameView();
        const createProjectile = view.createProjectile.bind(view);
        view.createProjectile = () => Object.assign(createProjectile(), { obstacleDistance });
        const manager = new ProjectileSystem(view);
        manager.createProjectile(infos, 'enemy');
        manager.update({ checkDamageCollisions: () => hasHit }, { checkDamageCollisions: () => false }, 5000);
        const [body] = view.projectileBodies;
        assert.deepEqual([body.impacts, body.disposals], [impacts, 1]);
    }
});

function trackedEnemy(isFighting = false) {
    return {
        isDead: false,
        updates: 0,
        disposals: 0,
        isFighting,
        position: { x: 0, y: 0, z: 0 },
        hitRadius: 9,
        update() {
            this.updates++;
        },
        checkDamageCollisions: () => false,
        die() {
            this.isDead = true;
        },
        dispose() {
            this.disposals++;
        },
    };
}

test('enemy system remembers deaths, unloads passive enemies, and retains fighting enemies', () => {
    const manager = new EnemySystem({ position: { x: 0, y: 0, z: 0 }, isDead: false }, new RecordedProjectiles(), new TestGameView());
    const passive = trackedEnemy();
    const chasing = trackedEnemy(true);
    manager.addEnemy(passive, { chunk: 'chunk', slot: 'blob/1' });
    manager.addEnemy(chasing, { chunk: 'chunk', slot: 'blob/2' });
    manager.deleteEnemyChunk('chunk');
    manager.updateEnemies(100);
    assert.equal(passive.disposals, 1);
    assert.equal(passive.updates, 0);
    assert.equal(chasing.disposals, 0);
    assert.equal(chasing.updates, 1);
    chasing.isDead = true;
    const replacement = trackedEnemy();
    manager.addEnemy(replacement, { chunk: 'chunk', slot: 'blob/2' });
    assert.equal(replacement.isDead, true);
    manager.dispose();
});

function createWorldContext() {
    const unloads = [];
    const layout = {
        getChunk: x => `${x}/0`, getChunksToLoad: chunk => [chunk], isInWorldBounds: () => true,
        getZoneForChunk: () => null, getItemsForChunk: () => [], getSpawnNumber: () => 1,
        getRandomPositionInChunk: x => ({ x: x + 100, y: 100 }),
    };
    const view = new TestGameView();
    view.unloadChunk = (chunk, complete, shouldUnload) => unloads.push({ chunk, complete, shouldUnload });
    const enemies = new EnemySystem({ position: { x: 0, y: 0, z: 0 }, isDead: false }, new RecordedProjectiles(), view);
    const encounters = new EncounterSystem([], enemies, () => {});
    return { layout, view, enemies, encounters, unloads, created: view.enemyBodies };
}

test('world cancels an obsolete chunk unload and discards pending spawning after disposal', () => {
    const fake = createWorldContext();
    const world = new World(fake.layout, fake.view, fake.enemies, fake.encounters);
    world.update({ x: 0, y: 0, z: 0 }, 0);
    const firstCount = fake.created.length;
    assert.ok(firstCount > 0);
    world.update({ x: 500, y: 0, z: 0 }, 100);
    const secondCount = fake.created.length;
    assert.equal(fake.unloads.length, 1);
    world.update({ x: 0, y: 0, z: 0 }, 0);
    assert.equal(fake.unloads[0].shouldUnload(), false);
    assert.equal(fake.created[0].disposeCount, 0);
    world.update({ x: 1000, y: 0, z: 0 }, 0);
    world.dispose();
    world.update({ x: 1000, y: 0, z: 0 }, 1000);
    assert.ok(secondCount > firstCount);
    assert.equal(fake.created.length, secondCount, 'nothing appears after disposal');
    assert.equal(fake.unloads[0].shouldUnload(), false);
    fake.enemies.dispose();
});

test('world stops searching when a chunk has no valid enemy spawn position', () => {
    const fake = createWorldContext();
    fake.view.hasSpace = false;
    const world = new World(fake.layout, fake.view, fake.enemies, fake.encounters);
    world.update({ x: 0, y: 0, z: 0 }, 0);
    assert.ok(fake.created.length > 0 && fake.created.length <= 300, `${fake.created.length} attempts`);
    assert.equal(fake.enemies.getDebugEnemies().length, 0);
    assert.ok(fake.created.every(body => body.disposeCount === 1));
    world.dispose();
    fake.enemies.dispose();
});

test('a complete gameplay session calls its view and releases its entities', context => {
    context.mock.method(Date, 'now', () => 1000);
    const body = createBody();
    const view = new TestGameView(body);
    const game = new Game(view, createPlayerProfile());
    game.update({ forwardPressed: true, backwardsPressed: false, leftPressed: false, rightPressed: false, aimDirection: 0, isFiring: true }, 100);
    assert.equal(body.presentations[0].movementDirection, 0);
    assert.equal(game.player.health, playerConfig.stats.health);
    game.dispose();
    assert.equal(body.disposeCount, 1);
    assert.equal(view.projectileBodies.length, 1);
    assert.equal(view.projectileBodies[0].disposals, 1);
    assert.ok(view.enemyBodies.every(enemyBody => enemyBody.disposeCount === 1));
});

test('gameplay projectiles and firing cooldowns advance only with simulated game time', context => {
    let now = 1000;
    context.mock.method(Date, 'now', () => now);
    const view = new TestGameView();
    const game = new Game(view, createPlayerProfile());
    context.after(() => game.dispose());
    const commands = { forwardPressed: false, backwardsPressed: false, leftPressed: false, rightPressed: false, aimDirection: 0, isFiring: true };
    game.update(commands, 16);
    assert.equal(view.projectileBodies.length, 1);
    const projectileBody = view.projectileBodies[0];
    const origin = { ...projectileBody.position };

    now += 60000;
    game.update(commands, 16);
    assert.equal(view.projectileBodies.length, 1, 'A pause must not finish the firing cooldown');
    assert.equal(projectileBody.disposals, 0, 'A projectile must not expire during a pause');
    const expectedDistance = playerConfig.stats.projectileSpeed * 30 * 16 / 1000;
    assert.ok(Math.abs(projectileBody.position.z - origin.z - expectedDistance) < 1e-8);

    game.update(commands, 500);
    assert.equal(view.projectileBodies.length, 2, 'Firing resumes when the game-time cooldown elapses');
});

test('game creates and disposes enemies as its world loads and unloads chunks', () => {
    const { Game: ScheduledGame } = loadTypeScript('../src/game/gameplay/game.ts', {
        './world/world-state': { WorldState: class {
            playerInitX = 0;
            playerInitY = 0;
        } },
        './world/world-layout': { WorldLayout: class {
            places = [];
            getChunk(x) {
                return `${x}/0`;
            }
            getChunksToLoad(chunk) {
                return [chunk];
            }
            isInWorldBounds() {
                return true;
            }
            getZoneForChunk() {
                return null;
            }
            getItemsForChunk() {
                return [];
            }
            getSpawnNumber() {
                return 1;
            }
            getRandomPositionInChunk(x) {
                return { x: x + 230, y: 230 };
            }
        } },
    });
    const playerBody = createBody();
    const view = new TestGameView(playerBody);
    const { enemyBodies } = view;
    const game = new ScheduledGame(view, createPlayerProfile());
    try {
        const firstBodies = [...enemyBodies];
        assert.ok(firstBodies.length > 0);
        assert.ok(firstBodies.every(({ disposeCount }) => disposeCount === 0));
        playerBody.setPosition({ x: 500, y: 0, z: 0 });
        game.update({ forwardPressed: false, backwardsPressed: false, leftPressed: false, rightPressed: false, aimDirection: 0, isFiring: false }, 100);
        assert.ok(enemyBodies.length > firstBodies.length);
        assert.ok(firstBodies.every(({ disposeCount }) => disposeCount === 1));
        assert.ok(enemyBodies.slice(firstBodies.length).every(({ disposeCount }) => disposeCount === 0));
    }
    finally {
        game.dispose();
    }
    assert.ok(enemyBodies.every(({ disposeCount }) => disposeCount === 1));
});

const idleCommands = {
    forwardPressed: false, backwardsPressed: false, leftPressed: false, rightPressed: false,
    aimDirection: 0, isFiring: false, rollPressed: false, interactPressed: false,
};

test('the game ends the run when the player dies', () => {
    const game = new Game(new TestGameView(), createPlayerProfile());
    assert.equal(game.getUiSnapshot().runState.status, 'playing');
    game.player.takeDamage(playerConfig.stats.health - 1);
    assert.equal(game.getUiSnapshot().runState.status, 'playing');
    game.update(idleCommands, playerConfig.hitProtection);
    game.player.takeDamage(1);
    assert.equal(game.getUiSnapshot().hud.health, 0);
    game.update(idleCommands, 16);
    game.update(idleCommands, 1200);
    assert.equal(game.getUiSnapshot().runState.status, 'dead');
    game.dispose();
});

test('cheat commands protect and move the player, and start the profile again', () => {
    const view = new TestGameView();
    const game = new Game(view, { ...createPlayerProfile(), crystals: 50, day: 4 });
    const spawn = { ...game.player.position };
    const getPlayer = () => game.getDebugSnapshot().player;

    game.send({ type: 'debugSetInvincible', isInvincible: true });
    game.player.takeDamage(1000);
    assert.equal(getPlayer().health, playerConfig.stats.health);
    game.send({ type: 'debugSetInvincible', isInvincible: false });
    game.player.takeDamage(10);
    assert.equal(getPlayer().health, playerConfig.stats.health - 10);

    game.send({ type: 'debugTeleport', x: 100, y: -200 });
    assert.deepEqual([getPlayer().x, getPlayer().y], [100, -200]);
    const { playerPosition } = game.update(idleCommands, 16);
    assert.deepEqual([playerPosition.x, playerPosition.z], [100, -200]);
    assert.equal(view.playerBody.presentations.at(-1).hasMoved, true, 'The camera must follow the teleport');
    assert.equal(view.playerBody.presentations.at(-1).movementDirection, null);
    game.send({ type: 'debugTeleport', x: NaN, y: 0 });
    assert.equal(getPlayer().x, 100, 'An empty position is ignored');
    game.send({ type: 'debugTeleport', x: 1e9, y: -1e9 });
    assert.ok(getPlayer().x < worldConfig.safeDrawWorldSize.length / 2);
    assert.ok(getPlayer().y > -worldConfig.safeDrawWorldSize.height / 2);
    game.send({ type: 'debugReturnToVillage' });
    assert.deepEqual([getPlayer().x, getPlayer().y], [spawn.x, spawn.z]);

    assert.equal(game.getUiSnapshot().hud.crystals, 50);
    game.send({ type: 'debugClearSave' });
    assert.deepEqual(JSON.parse(JSON.stringify(game.getUiSnapshot().profile)), JSON.parse(JSON.stringify(createPlayerProfile())));
    game.dispose();
});

test('debug commands spawn, kill and remove enemies', () => {
    const view = new TestGameView();
    const game = new Game(view, createPlayerProfile());
    const getEnemies = () => game.getDebugSnapshot().enemies.filter(({ id }) => !worldEnemies.has(id));
    const worldEnemies = new Set(game.getDebugSnapshot().enemies.map(({ id }) => id));
    game.send({ type: 'debugTeleport', x: 5000, y: 0 });
    game.send({ type: 'debugSpawnEnemy', enemy: 'lancer', x: 3000, y: 100 });
    game.send({ type: 'debugSpawnEnemyNearPlayer', enemy: 'brute', isElite: true, distance: 100, direction: Math.PI / 2 });
    game.send({ type: 'debugSpawnEnemy', enemy: 'dragon', x: 3000, y: 100 });
    game.send({ type: 'debugSpawnEnemy', enemy: 'blob', x: NaN, y: 0 });
    const [lancer, brute] = getEnemies();
    assert.equal(getEnemies().length, 2);
    assert.deepEqual([lancer.type, lancer.isElite, lancer.x, lancer.y, lancer.state, lancer.attackPhase], ['lancer', false, 3000, 100, 'idle', null]);
    assert.deepEqual([brute.type, brute.isElite, brute.health, brute.maxHealth, brute.spawnX], ['brute', true, 550, 550, 5100]);
    game.send({ type: 'debugKillEnemies', radius: 200 });
    assert.equal(getEnemies().map(({ type }) => type).join(), 'lancer');
    game.send({ type: 'debugRemoveEnemies' });
    assert.equal(getEnemies().length, 0);
    game.dispose();
});
