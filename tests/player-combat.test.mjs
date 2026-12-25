import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';

// Loaded together so that every module shares the same configuration.
const modules = new Map();
const load = path => loadTypeScript(`../src/game/gameplay/${path}.ts`, {}, {}, modules);
const { Player } = load('player/player');
const { playerConfig } = load('player/player-config');
const { PlayerStatSheet, computePlayerStats } = load('player/player-stats');
const { Shield } = load('player/shield');
const { MathUtils } = load('../math/math');
const { Enemy } = load('enemies/enemy');
const { EnemyTypes } = load('enemies/enemy-types');
const { ProjectileSystem } = load('projectiles/projectile-system');

const frame = 16;
const degrees = Math.PI / 180;
const idle = {
    forwardPressed: false, backwardsPressed: false, leftPressed: false, rightPressed: false,
    aimDirection: 0, isFiring: false, rollPressed: false, interactPressed: false,
};

function createBody(name, position = { x: 0, y: 0, z: 0 }) {
    const body = {
        name,
        position: { ...position },
        rotation: 0,
        isPassing: false,
        isOverlapping: false,
        /** The scenery starts here. */
        wallZ: Infinity,
        translate(x, z) {
            body.position = { x: body.position.x + x, y: body.position.y, z: Math.min(body.wallZ, body.position.z + z) };
        },
        setPosition(next) {
            body.position = { ...next };
        },
        setPassingThroughEnemies(isPassing) {
            body.isPassing = isPassing;
        },
        isOverlappingEnemy: () => body.isOverlapping,
        hasLineOfSight: () => true,
        present(state) {
            body.presentation = state;
        },
        showDamage() {},
        showDeath() {},
        dispose() {},
    };
    return body;
}

function createSession() {
    let time = 10000;
    const bodies = [];
    const projectiles = new ProjectileSystem({
        createProjectile(id, infos) {
            const body = {
                position: { ...infos.shooterPosition },
                direction: infos.direction,
                obstacleDistance: Infinity,
                isDisposed: false,
                setPosition(position) {
                    body.position = position;
                },
                showImpact() {},
                dispose() {
                    body.isDisposed = true;
                },
            };
            bodies.push(body);
            return body;
        },
    }, () => time);
    const body = createBody('player');
    const player = new Player(body, projectiles);
    /** Plays frames; a pressed roll only lasts one of them. */
    const play = (commands, duration = frame) => {
        for (let elapsed = 0; elapsed < duration; elapsed += frame) {
            time += frame;
            player.update({ ...idle, ...commands, rollPressed: Boolean(commands.rollPressed) && elapsed === 0 }, frame);
        }
    };
    return { player, body, projectiles, shots: bodies, play };
}

test('a shot leaves in every direction at once, even behind a moving player', () => {
    for (const angle of [0, 99, 180, -101]) {
        const { player, body, shots, play } = createSession();
        play({ forwardPressed: true, isFiring: true, aimDirection: angle * degrees });
        assert.equal(shots.length, 1, `${angle}°`);
        assert.ok(Math.abs(shots[0].direction - MathUtils.normalizeAngle(angle * degrees)) < 1e-9, 'The shot follows the aim, not the body');
        assert.equal(body.presentation.hasFired, true);
        assert.equal(player.getDebugState().canFire, true);
    }
});

test('firing slows the player down and makes it walk backward from an aim behind it, until a moment after the trigger is released', () => {
    const walk = (commands, modifiers = []) => {
        const session = createSession();
        session.player.setStatModifiers(modifiers);
        session.play({ forwardPressed: true, ...commands }, 800);
        return session;
    };
    const aimDirection = 180 * degrees;
    const distance = walk({}).player.position.z;
    const firing = walk({ isFiring: true, aimDirection });
    assert.ok(Math.abs(firing.player.position.z / distance - playerConfig.stats.firingSpeed) < 1e-9);
    assert.ok(Math.abs(firing.player.rotation - aimDirection) < 1e-9, 'The player walks backward');
    assert.deepEqual([firing.body.presentation.movementDirection, firing.body.presentation.isAiming], [0, true]);

    // The speed comes back with the first frame without the trigger; the body keeps facing the aim a moment longer.
    const { z } = firing.player.position;
    firing.play({ forwardPressed: true, aimDirection });
    assert.ok(Math.abs(firing.player.position.z - z - playerConfig.stats.speed * 30 * frame / 1000) < 1e-9);
    firing.play({ forwardPressed: true, aimDirection }, playerConfig.aimHold - 2 * frame);
    assert.equal(firing.body.presentation.isAiming, true, 'The body does not swing between two shots');
    firing.play({ forwardPressed: true, aimDirection }, 800);
    assert.equal(firing.body.presentation.isAiming, false);
    assert.ok(Math.abs(firing.player.rotation) < 1e-9, 'The body faces the movement again');

    const harness = { stat: 'firingSpeed', add: 0.15 };
    assert.ok(Math.abs(walk({ isFiring: true }, [harness]).player.position.z / distance - 0.85) < 1e-9);
    assert.ok(Math.abs(walk({ isFiring: true }, [harness, harness, harness]).player.position.z / distance - 1) < 1e-9, 'Firing never speeds up');
});

test('an aiming player walks straight, and only turns round when its aim is too far behind', () => {
    const { player, play } = createSession();
    /** Angle of the body from the movement, in degrees, once it has turned. */
    const walk = (aim, commands = { forwardPressed: true }) => {
        play({ ...commands, isFiring: true, aimDirection: aim * degrees }, 480);
        return Math.round(MathUtils.normalizeAngle(player.rotation) / degrees) % 360;
    };
    assert.deepEqual([0, 45, 90, 109].map(aim => walk(aim)), [0, 0, 0, 0], 'The body stays on the movement');
    assert.equal(walk(111), 180, 'The aim is too far behind');
    assert.deepEqual([109, 90, 71].map(aim => walk(aim)), [180, 180, 180], 'It does not turn back at once');
    assert.equal(walk(69), 0);
    assert.equal(walk(-111), 180);
    assert.equal(walk(0, { backwardsPressed: true }), 0, 'Going back while aiming ahead keeps the body in place');
    assert.equal(walk(90, {}), 90, 'A still body faces the aim');
});

test('the aim stays within reach of the torso while the body turns round', () => {
    const { player, shots, play } = createSession();
    const { start } = playerConfig.backwardWalk;
    const checkTurn = (commands, message) => {
        const from = player.rotation;
        for (let elapsed = 0; elapsed < 480; elapsed += frame) {
            play({ ...commands, isFiring: true });
            const angle = Math.abs(MathUtils.angleDifference(player.rotation, commands.aimDirection));
            assert.ok(angle <= start + 1e-9, `${message}: ${angle / degrees}°`);
        }
        assert.ok(Math.abs(MathUtils.angleDifference(from, player.rotation)) > 179 * degrees, message);
    };
    for (const side of [1, -1]) {
        play({ forwardPressed: true, isFiring: true, aimDirection: side * 105 * degrees }, 480);
        checkTurn({ forwardPressed: true, aimDirection: side * 111 * degrees }, 'To backward');
        checkTurn({ forwardPressed: true, aimDirection: side * 69 * degrees }, 'To forward');
        checkTurn({ backwardsPressed: true, aimDirection: side * 80 * degrees }, 'Opposite movement');
        play({}, 1000);
        player.rotation = 0;
    }
    assert.ok(shots.length > 6);
    for (const { direction } of shots) {
        const isOnAim = [105, 111, 69, 80].some(angle => Math.abs(Math.abs(MathUtils.angleDifference(0, direction)) - angle * degrees) < 1e-9);
        assert.ok(isOnAim, 'Every shot follows the aim exactly');
    }
});

test('a still body turns to the aim by the shortest way, at a limited speed, and fires at once', () => {
    const { player, shots, play } = createSession();
    const aimDirection = 190 * degrees;
    play({ aimDirection, isFiring: true }, 160);
    assert.equal(shots.length > 0, true);
    assert.ok(Math.abs(player.rotation - (360 - 86.4) * degrees) < 1e-6);
    play({ aimDirection }, 400);
    assert.ok(Math.abs(player.rotation - aimDirection) < 1e-9);
});

test('a roll covers its distance in a locked direction, without firing, then recharges', () => {
    const { player, body, shots, play } = createSession();
    const { duration, distance } = playerConfig.roll;
    play({ rollPressed: true, forwardPressed: true });
    assert.equal(body.isPassing, true);
    assert.equal(player.rollCharge, 0);
    play({ leftPressed: true, isFiring: true }, duration - frame);
    assert.ok(Math.abs(player.position.z - distance) < 1e-6);
    assert.equal(player.position.x, 0);
    assert.equal(shots.length, 0);
    assert.equal(body.isPassing, false);

    play({ rollPressed: true, forwardPressed: true }, frame);
    assert.ok(player.position.z < distance + 2, 'The roll is recharging');
    play({}, playerConfig.stats.rollCooldown);
    assert.equal(player.rollCharge, 1);
    const { z } = player.position;
    play({ rollPressed: true, forwardPressed: true }, duration);
    assert.ok(Math.abs(player.position.z - z - distance) < 1e-6);
});

test('a roll without movement follows the body', () => {
    const { player, play } = createSession();
    player.rotation = Math.PI / 2;
    play({ rollPressed: true }, playerConfig.roll.duration);
    assert.ok(Math.abs(player.position.x - playerConfig.roll.distance) < 1e-6);
});

test('a roll stops against the scenery and starts its cooldown', () => {
    const { player, body, play } = createSession();
    body.wallZ = 30;
    play({ rollPressed: true, forwardPressed: true }, 160);
    assert.equal(player.position.z, 30);
    assert.equal(player.getDebugState().roll.isRolling, false);
    assert.ok(player.getDebugState().roll.cooldownRemaining > 0);
});

test('a roll that ends inside an enemy lets the player leave it', () => {
    const { body, play } = createSession();
    play({ rollPressed: true, forwardPressed: true });
    body.isOverlapping = true;
    play({}, playerConfig.roll.duration);
    assert.equal(body.isPassing, true);
    body.isOverlapping = false;
    play({ forwardPressed: true });
    assert.equal(body.isPassing, false);
});

test('a roll protects for its first part only', () => {
    const { player, play } = createSession();
    play({ rollPressed: true });
    player.takeDamage(10);
    assert.equal(player.health, player.maxHealth);
    play({}, playerConfig.roll.invulnerability);
    assert.equal(player.getDebugState().roll.isRolling, true);
    player.takeDamage(10);
    assert.equal(player.health, player.maxHealth - 10);
});

test('a hit protects the player for a while', () => {
    const { player, play } = createSession();
    player.takeDamage(10);
    player.takeDamage(10);
    assert.equal(player.health, player.maxHealth - 10);
    play({}, playerConfig.hitProtection + frame);
    player.takeDamage(10);
    assert.equal(player.health, player.maxHealth - 20);
});

test('the shield absorbs damage before health, and temporary points are limited', () => {
    const { player, play } = createSession();
    player.addTemporaryShield(15);
    player.takeDamage(10);
    assert.deepEqual([player.shieldPoints, player.health], [5, player.maxHealth]);
    play({}, playerConfig.hitProtection + frame);
    player.takeDamage(10);
    assert.deepEqual([player.shieldPoints, player.health], [0, player.maxHealth - 5]);
    player.addTemporaryShield(1000);
    assert.equal(player.shieldPoints, 40);
});

test('the shield capacity comes back in steps after a delay without damage', () => {
    const shield = new Shield();
    shield.update(0, 10);
    shield.update(1500, 10);
    assert.equal(shield.points, 10);
    assert.equal(shield.absorb(25), 15);
    shield.update(4999, 10);
    assert.equal(shield.points, 0);
    shield.update(1, 10);
    assert.equal(shield.points, 5);
    shield.absorb(1);
    shield.update(4999, 10);
    assert.equal(shield.points, 4, 'Damage starts the delay again');
    shield.update(1501, 10);
    assert.equal(shield.points, 10);
    shield.update(10000, 10);
    assert.equal(shield.points, 10, 'The capacity is never exceeded');
});

test('an enemy projectile passes through enemies and hurts the player', () => {
    const { player, projectiles, body, play } = createSession();
    const createEnemy = (name, z) => new Enemy(createBody(name, { x: 0, y: 0, z }), EnemyTypes.blob, projectiles);
    const shooter = createEnemy('shooter', 100);
    const other = createEnemy('other', 50);
    const enemies = { checkDamageCollisions: projectile => [shooter, other].some(enemy => enemy.checkDamageCollisions(projectile)) };
    shooter.rotation = Math.PI;
    assert.equal(shooter.tryFire(), true);
    for (let elapsed = 0; elapsed < 1000; elapsed += frame) {
        projectiles.update(player, enemies, frame);
    }
    assert.equal(other.health, other.maxHealth);
    assert.equal(shooter.health, shooter.maxHealth);
    assert.equal(player.health, player.maxHealth - EnemyTypes.blob.stats.damage);

    body.rotation = 0;
    play({ isFiring: true });
    for (let elapsed = 0; elapsed < 1000; elapsed += frame) {
        projectiles.update(player, enemies, frame);
    }
    assert.equal(other.health, other.maxHealth - playerConfig.stats.damage);
    assert.equal(shooter.health, shooter.maxHealth, 'The first enemy stops the projectile');
});

test('a fast projectile cannot jump over its target between two frames', () => {
    const { player, projectiles } = createSession();
    const enemy = new Enemy(createBody('enemy', { x: 0, y: 0, z: 60 }), EnemyTypes.blob, projectiles);
    player.tryFire(0);
    projectiles.update(player, enemy, 500);
    assert.equal(enemy.health, enemy.maxHealth - playerConfig.stats.damage);
});

test('the oldest projectile disappears when too many are in flight', () => {
    const { projectiles, shots } = createSession();
    const infos = { faction: 'enemy', shooterPosition: { x: 0, y: 0, z: 0 }, speed: 1, direction: 0, damage: 5, range: 100, radius: 1 };
    for (let index = 0; index < 301; index++) {
        projectiles.createProjectile(infos, 'enemy');
    }
    assert.equal(projectiles.countByFaction('enemy'), 300);
    assert.deepEqual([shots[0].isDisposed, shots[1].isDisposed], [true, false]);
});

test('statistics add fixed bonuses, then multiply, then respect their limits', () => {
    const base = playerConfig.stats;
    const stats = computePlayerStats(base, [
        { stat: 'damage', multiply: 1.5 },
        { stat: 'damage', add: 10 },
        { stat: 'health', add: 500 },
        { stat: 'fireRate', multiply: 100 },
        { stat: 'firingSpeed', add: 5 },
        { stat: 'rollCooldown', multiply: 0 },
    ]);
    assert.equal(stats.damage, (base.damage + 10) * 1.5);
    assert.deepEqual([stats.health, stats.fireRate, stats.firingSpeed, stats.rollCooldown], [100, 10, 1, 400]);
    assert.equal(stats.range, base.range);

    const sheet = new PlayerStatSheet();
    sheet.setModifiers([{ stat: 'health', add: 20 }]);
    assert.equal(sheet.current.health, base.health + 20);
    sheet.setModifiers([]);
    assert.equal(sheet.current.health, base.health);
});
