import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';

// Loaded together so that every module shares the same configuration and random seed.
const modules = new Map();
const load = path => loadTypeScript(`../src/game/${path}.ts`, {}, {}, modules);
const { Random } = load('math/random');
const { EnemySystem } = load('gameplay/enemies/enemy-system');
const { EnemyTypes } = load('gameplay/enemies/enemy-types');
const { enemyConfig } = load('gameplay/enemies/enemy-config');
const { ProjectileSystem } = load('gameplay/projectiles/projectile-system');
const { World } = load('gameplay/world/world');
const { WorldLayout } = load('gameplay/world/world-layout');
const { EncounterSystem } = load('gameplay/world/encounter-system');
const { worldConfig } = load('gameplay/world/world-config');
const { playerConfig } = load('gameplay/player/player-config');
Random.setSeed('enemies');
// Grass takes no space, and most of the time to fill a chunk.
const forest = load('gameplay/world/biomes').Biomes.biomes[load('gameplay/world/world-types').BiomeType.forest];
forest.items = forest.items.filter(({ isGroundCover }) => !isGroundCover);

const frame = 16;
const { hub } = worldConfig;
const enemyLimit = hub.radius + hub.enemyMargin;
const far = { x: 5000, z: 0 };

/** A fight on an open field: gameplay entities with bodies that only collide with a wall. */
function createField({ playerPosition = far, isWall = () => false } = {}) {
    let time = 0;
    const bodies = new Map();
    const shots = [];
    const player = {
        position: { x: playerPosition.x, y: 0, z: playerPosition.z },
        isDead: false,
        isInvulnerable: false,
        isPassingThroughEnemies: false,
        hits: [],
        takeDamage: damage => player.hits.push(damage),
        checkDamageCollisions: () => false,
    };
    const view = {
        hasSight: true,
        createEnemy(name, appearance, position) {
            const body = {
                name,
                appearance,
                position: { ...position },
                rotation: 0,
                presentations: [],
                translate(x, z) {
                    const next = { x: body.position.x + x, y: 0, z: body.position.z + z };
                    if (!isWall(next)) {
                        body.position = next;
                    }
                },
                setPosition: next => body.position = { ...next },
                hasLineOfSight: () => view.hasSight,
                present: state => body.presentations.push(state),
                showDamage() {},
                showRecovery() {},
                showDeath: () => body.isDead = true,
                dispose() {},
            };
            bodies.set(name, body);
            return body;
        },
        createProjectile(id, infos, owner) {
            shots.push({ ...infos, owner, time });
            const body = {
                position: { ...infos.shooterPosition }, obstacleDistance: Infinity, impacts: 0, disposals: 0,
                setPosition: position => body.position = position,
                showImpact: () => body.impacts++,
                dispose: () => body.disposals++,
            };
            view.lastProjectile = body;
            return body;
        },
        isEnemySpaceAvailable: () => true,
    };
    const projectiles = new ProjectileSystem(view, () => time);
    const impacts = [];
    const enemies = new EnemySystem(player, projectiles, view, () => impacts.push('charge'));
    let slot = 0;
    const spawn = (type, x, z, options = {}) => {
        const known = new Set(bodies.keys());
        enemies.spawnEnemy({ type, position: { x: player.position.x + x, y: 0, z: player.position.z + z }, chunk: 'field', slot: `${slot++}`, ...options });
        const body = [...bodies.values()].find(({ name }) => !known.has(name));
        return { body, get state() {
            return enemies.getDebugEnemies().find(({ id }) => id === body.name);
        } };
    };
    const play = (duration, onFrame = () => {}) => {
        for (let elapsed = 0; elapsed < duration; elapsed += frame) {
            time += frame;
            enemies.updateEnemies(frame);
            onFrame(time);
        }
    };
    /** Hits an enemy as a projectile of the player would. */
    const hit = (body, damage) => enemies.checkDamageCollisions({ faction: 'player', damage, radius: 1, hitTargets: new Set(), previousPosition: body.position, position: body.position });
    return { player, view, enemies, projectiles, shots, impacts, spawn, play, hit };
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('out of combat, an enemy stays around its spawn point and rests most of the time', () => {
    const { spawn, play } = createField();
    for (const type of Object.keys(EnemyTypes)) {
        const enemy = spawn(type, 2000, 0);
        const spawnPosition = { ...enemy.body.position };
        const states = { idle: 0, wander: 0 };
        let farthest = 0;
        play(120000, () => {
            states[enemy.state.state]++;
            farthest = Math.max(farthest, distance(enemy.body.position, spawnPosition));
        });
        assert.ok(farthest > 5, `${type} never walks`);
        assert.ok(farthest <= EnemyTypes[type].wanderRadius + 1e-6, `${type} went ${farthest} away`);
        assert.ok(states.idle > states.wander, `${type} walks more than it rests`);
        const still = enemy.body.presentations.filter(({ motion }) => motion === 'idle').length;
        assert.ok(still > enemy.body.presentations.length / 2);
    }
});

test('an enemy notices a player in sight, a very close one, and the one who hurts it', () => {
    const { detectionRange } = EnemyTypes.blob;
    const cases = [
        { z: detectionRange - 10, hasSight: true, isNoticed: true },
        { z: detectionRange - 10, hasSight: false, isNoticed: false },
        { z: detectionRange * 0.5, hasSight: false, isNoticed: true },
        { z: detectionRange + 40, hasSight: true, isNoticed: false },
        { z: detectionRange + 40, hasSight: true, isHurt: true, isNoticed: true },
    ];
    for (const { z, hasSight, isHurt, isNoticed } of cases) {
        const { spawn, play, view, hit } = createField();
        view.hasSight = hasSight;
        const enemy = spawn('blob', 0, z);
        if (isHurt) {
            hit(enemy.body, 1);
        }
        play(frame);
        assert.equal(enemy.state.state, isNoticed ? 'alert' : 'idle', JSON.stringify({ z, hasSight, isHurt }));
        play(enemyConfig.alertDuration + frame);
        assert.equal(enemy.state.state, isNoticed ? 'engage' : 'idle');
    }
});

test('an enemy entering combat calls the close members of its group only', () => {
    const { spawn, play, hit } = createField();
    const caller = spawn('blob', 0, 900, { groupId: 'camp' });
    const close = spawn('spitter', 100, 900, { groupId: 'camp' });
    const distant = spawn('blob', -200, 900, { groupId: 'camp' });
    const stranger = spawn('blob', 0, 940);
    hit(caller.body, 1);
    play(3 * frame);
    assert.deepEqual([caller, close, distant, stranger].map(enemy => enemy.state.state), ['alert', 'alert', 'idle', 'idle']);
});

test('an enemy follows the player however far from its spawn point, and only forgets a player far from itself', () => {
    const { player, spawn, play, hit, shots } = createField();
    const enemy = spawn('blob', 0, 150);
    const home = { ...enemy.body.position };
    hit(enemy.body, 10);
    const { health } = enemy.state;
    play(40000, () => {
        // The player stays just ahead.
        player.position = { ...enemy.body.position, x: enemy.body.position.x - 190 };
    });
    assert.equal(enemy.state.state, 'engage');
    assert.ok(distance(enemy.body.position, home) > 700, `only went ${distance(enemy.body.position, home)} away`);
    assert.equal(enemy.state.health, health);

    // The player runs away: the enemy forgets it, heals at once, and walks home without attacking.
    const far = { ...enemy.body.position };
    player.position = { x: far.x - 3000, y: 0, z: far.z };
    play(enemyConfig.lostDelay + 500);
    assert.equal(enemy.state.state, 'return');
    assert.equal(enemy.state.health, enemy.state.maxHealth, 'It recovers as soon as it gives up');
    assert.ok(distance(enemy.body.position, home) > 600, 'It is still far from home');
    const shotCount = shots.length;

    // On its way home, it fights again a player who comes back.
    player.position = { ...enemy.body.position, x: enemy.body.position.x - 100 };
    play(enemyConfig.alertDuration + 500);
    assert.equal(enemy.state.state, 'engage');

    player.position = { x: far.x - 5000, y: 0, z: far.z };
    play(60000);
    assert.ok(shots.length >= shotCount);
    assert.ok(['idle', 'wander'].includes(enemy.state.state));
    assert.ok(distance(enemy.body.position, home) <= EnemyTypes.blob.wanderRadius);
});

test('combat ends when the player dies, hides in the safe zone, or stays far for a while', () => {
    const start = () => {
        const field = createField({ playerPosition: { x: hub.x - enemyLimit - 10, z: hub.y } });
        const enemy = field.spawn('blob', -150, 0);
        field.play(1000);
        assert.equal(enemy.state.state, 'engage');
        return { ...field, enemy };
    };
    const dead = start();
    dead.player.isDead = true;
    dead.play(500);
    assert.equal(dead.enemy.state.state === 'return' || dead.enemy.state.state === 'idle', true);

    const hidden = start();
    hidden.player.position = { x: hub.x - enemyLimit + 5, y: 0, z: hub.y };
    hidden.play(500);
    assert.notEqual(hidden.enemy.state.state, 'engage');

    const lost = start();
    lost.player.position = { x: hub.x - enemyLimit - 1000, y: 0, z: hub.y };
    lost.play(enemyConfig.lostDelay - 500);
    assert.equal(lost.enemy.state.state, 'engage');
    lost.play(1000);
    assert.notEqual(lost.enemy.state.state, 'engage');
});

test('enemies never end up on top of each other, idle or fighting', () => {
    for (const z of [900, 200]) {
        const { spawn, play } = createField();
        const enemies = ['blob', 'brute', 'hopper', 'blob', 'spitter'].map((type, index) => spawn(type, index, z));
        play(8000);
        for (const [index, first] of enemies.entries()) {
            for (const second of enemies.slice(index + 1)) {
                const contact = EnemyTypes[first.state.type].hitRadius + EnemyTypes[second.state.type].hitRadius;
                const gap = distance(first.body.position, second.body.position) - contact;
                assert.ok(gap > -1, `${first.state.type} and ${second.state.type} overlap by ${-gap}`);
            }
        }
    }
});

test('attackers coming from the same side spread around the player', () => {
    const { player, spawn, play } = createField();
    const enemies = [-20, 0, 20].map(x => spawn('blob', x, 200));
    play(20000);
    const angles = enemies.map(({ body }) => Math.atan2(body.position.x - player.position.x, body.position.z - player.position.z));
    for (const [first, second] of [[0, 1], [1, 2], [0, 2]]) {
        assert.ok(Math.cos(angles[first] - angles[second]) < Math.cos(Math.PI / 5), 'Two attackers stand in the same place');
    }
});

test('no enemy of the world appears in the safe zone', () => {
    const layout = new WorldLayout();
    const spawned = [];
    const view = {
        worldAssetShapes: { getVariantCount: () => 1, getShape: () => ({ minX: -1, maxX: 1, minZ: -1, maxZ: 1, height: 2, isSolid: true }) },
        initializeWorld() {}, loadChunk() {},
        unloadChunk: (chunk, onUnloaded) => onUnloaded(),
    };
    const system = { deleteEnemyChunk() {}, onEnemyDeath: () => () => {}, spawnEnemy: ({ position }) => {
        spawned.push(position);
        return true;
    } };
    const world = new World(layout, view, system, new EncounterSystem(layout.places, system, () => {}));
    for (let x = hub.x; x > hub.x - 3500; x -= 500) {
        for (const y of [-1000, 0, 1000]) {
            world.update({ x, y: 0, z: y }, 0);
            world.update({ x, y: 0, z: y }, 10000);
        }
    }
    assert.ok(spawned.length > 5, `only ${spawned.length} enemies`);
    const closest = Math.min(...spawned.map(({ x, z }) => Math.hypot(x - hub.x, z - hub.y)));
    assert.ok(closest >= hub.safeRadius, `an enemy appears ${closest} from the village`);
});

test('no enemy enters the safe zone, whatever its attack, and a chase ends there', () => {
    for (const type of Object.keys(EnemyTypes)) {
        const { player, spawn, play } = createField({ playerPosition: { x: hub.x - enemyLimit - 5, z: hub.y } });
        const enemy = spawn(type, -80, 0);
        let closest = Infinity;
        const states = new Set();
        play(15000, time => {
            closest = Math.min(closest, Math.hypot(enemy.body.position.x - hub.x, enemy.body.position.z - hub.y));
            states.add(enemy.state.state);
            // In and out of the shelter.
            player.position = { ...player.position, x: hub.x - enemyLimit + (time % 4000 < 3000 ? -5 : 5) };
        });
        assert.ok(closest >= enemyLimit, `${type} came ${closest} from the village`);
        assert.ok(states.has('engage') && states.has('return'), `${type}: ${[...states]}`);
    }
});

test('an enemy projectile vanishes at the edge of the village', () => {
    const { player, projectiles, view, enemies } = createField();
    const shooterPosition = { x: hub.x - hub.radius - 20, y: 0, z: hub.y };
    const infos = { style: 'blob', shooterPosition, speed: 5, direction: Math.PI / 2, damage: 5, range: 400, radius: 2 };
    projectiles.createProjectile({ ...infos, faction: 'enemy' }, 'enemy');
    const enemyShot = view.lastProjectile;
    projectiles.createProjectile({ ...infos, faction: 'player' }, 'player');
    for (let elapsed = 0; elapsed < 500; elapsed += frame) {
        projectiles.update(player, enemies, frame);
    }
    assert.deepEqual([enemyShot.disposals, enemyShot.impacts], [1, 0]);
    assert.ok(Math.hypot(enemyShot.position.x - hub.x, enemyShot.position.z - hub.y) > hub.radius - 5);
    assert.equal(projectiles.countByFaction('player'), 1);
});

/** Places the player in attack range and records the first attack. */
function watchFirstAttack(type, options) {
    const field = createField(options);
    const { range } = EnemyTypes[type].stats;
    const enemy = field.spawn(type, 0, range * 0.8);
    const phases = [];
    field.play(12000, time => {
        const { attack } = enemy.body.presentations.at(-1);
        phases.push({ time, phase: attack?.phase ?? null, attack, state: enemy.state?.attackPhase, position: { ...enemy.body.position } });
    });
    return { ...field, enemy, phases };
}

test('every behavior announces its attack for its whole windup before launching it, then rests', () => {
    for (const type of Object.keys(EnemyTypes)) {
        const { phases, shots, player } = watchFirstAttack(type);
        const { windup, stats } = EnemyTypes[type];
        const start = phases.findIndex(({ phase }) => phase === 'windup');
        const strike = phases.findIndex(({ phase }) => phase === 'strike' || phase === 'recover');
        const recover = phases.findIndex(({ phase }) => phase === 'recover');
        assert.ok(start >= 0 && start < strike && strike <= recover, type);
        assert.ok(phases.slice(0, strike).filter(({ phase }) => phase).every(({ phase }) => phase === 'windup'));
        const announced = phases[strike].time - phases[start].time;
        assert.ok(announced >= windup, `${type}: ${announced} ms`);
        assert.ok(shots.every(({ time }) => time >= phases[strike].time), `${type} shoots during its windup`);
        const progress = phases.slice(start, strike).map(({ attack }) => attack.progress);
        assert.ok(progress.every((value, index) => index === 0 || value > progress[index - 1]));
        const isDash = stats.projectileSpeed === 0;
        assert.equal(shots.length > 0, !isDash, type);
        assert.equal(player.hits.length > 0, isDash, `${type} hits by contact`);
        assert.ok(player.hits.every(damage => damage === stats.damage));
        // One hit, or one volley, per attack, and the four rings of a salvo.
        const strikes = phases.filter(({ phase }, index) => phase === 'strike' && phases[index - 1]?.phase === 'windup');
        const volleys = new Set(shots.map(({ time }) => time)).size;
        const maxVolleys = strikes.reduce((sum, { attack }) => sum + (attack.kind === 'salvo' ? 4 : 1), 0);
        assert.ok((isDash ? player.hits.length : volleys) <= maxVolleys);
    }
});

test('each shooter has its own pattern', () => {
    const getVolleys = type => {
        const volleys = new Map();
        for (const { time, direction } of watchFirstAttack(type).shots) {
            volleys.set(time, [...volleys.get(time) ?? [], direction * 180 / Math.PI]);
        }
        return [...volleys.values()];
    };
    assert.equal(getVolleys('blob')[0].length, 1);
    assert.equal(getVolleys('lancer')[0].length, 1);
    const [left, middle, right] = getVolleys('spitter')[0];
    assert.deepEqual([Math.round(middle - left), Math.round(right - middle)], [15, 15]);
});

test('the spiker alternates one ring and a salvo of four rings that turn, without moving during the salvo', () => {
    const { phases, shots } = watchFirstAttack('spiker');
    const attacks = [];
    phases.forEach(({ phase, attack, time, position }, index) => {
        if (phase === 'windup' && phases[index - 1]?.phase !== 'windup') {
            attacks.push({ kind: attack.kind, windupStart: time, positions: [], rings: new Map() });
        }
        if (phase) {
            const current = attacks.at(-1);
            assert.equal(attack.kind, current.kind, 'An attack is announced for what it is');
            current.positions.push(position);
            const volley = shots.filter(shot => shot.time === time);
            if (volley.length > 0) {
                current.rings.set(time, volley.map(({ direction }) => direction * 180 / Math.PI));
            }
        }
    });
    assert.deepEqual(attacks.slice(0, 4).map(({ kind }) => kind), ['ring', 'salvo', 'ring', 'salvo']);
    const [ring, salvo, nextRing] = attacks;
    const [[, firstRing]] = ring.rings;
    assert.equal(ring.rings.size, 1);
    assert.equal(firstRing.length, 10);
    assert.equal(Math.round(firstRing[1] - firstRing[0]), 36);
    const [[, secondRing]] = nextRing.rings;
    assert.equal(Math.round(secondRing[0] - firstRing[0]), 18, 'A ring fills the gaps of the previous one');

    const times = [...salvo.rings.keys()];
    const rings = [...salvo.rings.values()];
    assert.equal(rings.length, 4);
    assert.ok(times[0] - salvo.windupStart >= EnemyTypes.spiker.windup);
    const gap = 30;
    for (const [index, directions] of rings.entries()) {
        assert.equal(directions.length, 12);
        assert.equal(Math.round(directions[1] - directions[0]), gap);
        if (index > 0) {
            assert.ok(Math.abs(times[index] - times[index - 1] - 200) <= frame);
            assert.equal(Math.round(directions[0] - rings[index - 1][0]), 6, 'Each ring turns the same way');
        }
    }
    assert.ok(salvo.positions.every(position => distance(position, salvo.positions[0]) === 0), 'The spiker stands still');
    assert.ok(nextRing.windupStart - times.at(-1) >= 1000 / EnemyTypes.spiker.stats.fireRate, 'The rest counts from the last ring');
});

test('a new fight of a spiker starts with the single ring', () => {
    const { player, spawn, play } = createField();
    const enemy = spawn('spiker', 0, 150);
    const getLastAttack = () => enemy.body.presentations.findLast(({ attack }) => attack)?.attack;
    while (getLastAttack()?.phase !== 'strike') {
        play(frame);
    }
    const { position } = player;
    player.position = { ...position, z: position.z - 3000 };
    play(enemyConfig.lostDelay + 5000);
    assert.notEqual(enemy.state.state, 'engage');
    enemy.body.presentations.length = 0;
    player.position = { ...enemy.body.position, z: enemy.body.position.z - 150 };
    play(2000);
    assert.equal(getLastAttack().kind, 'ring');
});

test('the lancer aim freezes before the shot, so a moving player escapes it', () => {
    const { player, spawn, play, shots } = createField();
    const enemy = spawn('lancer', 0, 300);
    let lockedDirection = null;
    let lockedTime = 0;
    play(5000, () => {
        const { attack } = enemy.body.presentations.at(-1);
        if (shots.length === 0) {
            player.position = { ...player.position, x: player.position.x + 85 * frame / 1000 };
        }
        if (attack?.phase === 'windup' && attack.isDirectionLocked && shots.length === 0) {
            lockedDirection ??= attack.direction;
            lockedTime += frame;
            assert.equal(attack.direction, lockedDirection);
        }
    });
    assert.ok(Math.abs(lockedTime - 200) <= 2 * frame, `${lockedTime} ms`);
    assert.equal(shots[0].direction, lockedDirection);
});

test('a charge is felt when it ends on the player or on an obstacle, not in the void', () => {
    const countImpacts = (player, options) => {
        const field = createField(options);
        Object.assign(field.player, player);
        field.spawn('brute', 0, 150);
        field.play(3000);
        return field.impacts.length;
    };
    assert.equal(countImpacts({}), 1);
    assert.equal(countImpacts({}, { isWall: ({ z }) => z < far.z + 60 }), 1);
    assert.equal(countImpacts({ isInvulnerable: true, isPassingThroughEnemies: true }), 0);
});

test('a charge into an obstacle stuns the brute, and a rolling player is not touched', () => {
    const wallZ = far.z + 60;
    const { enemy, phases, player } = watchFirstAttack('brute', { isWall: ({ z }) => z < wallZ });
    const stunned = phases.filter(({ state }) => state === 'stunned');
    assert.ok(stunned.length * frame >= 1500);
    assert.equal(player.hits.length, 0);
    assert.ok(enemy.body.presentations.some(({ motion, motionProgress }) => motion === 'stunned' && motionProgress > 0.9));

    const field = createField();
    Object.assign(field.player, { isInvulnerable: true, isPassingThroughEnemies: true });
    const brute = field.spawn('brute', 0, 150);
    const start = brute.body.position.z;
    let farthest = 0;
    field.play(3000, () => farthest = Math.max(farthest, start - brute.body.position.z));
    assert.ok(farthest > 250, 'The charge goes through');
    assert.equal(field.player.hits.length, 0);
});

test('an enemy does not shoot when something cuts its line, and steps aside', () => {
    const { view, spawn, play, shots } = createField();
    const enemy = spawn('blob', 0, 150);
    view.hasSight = false;
    const { x } = enemy.body.position;
    play(4000);
    assert.equal(shots.length, 0);
    assert.ok(Math.abs(enemy.body.position.x - x) > 20);
});

test('speed and rate multipliers slow an enemy down', () => {
    const { spawn, play, enemies, shots, view } = createField();
    const enemy = spawn('blob', 0, 150);
    play(1000);
    const [blob] = enemies.activeEnemies.keys();
    blob.speedMultiplier = 0;
    blob.rateMultiplier = 0;
    view.hasSight = true;
    const { x, z } = enemy.body.position;
    const shotCount = shots.length;
    play(5000);
    assert.deepEqual([enemy.body.position.x, enemy.body.position.z, shots.length], [x, z, shotCount]);
});

test('an elite is bigger, tougher and hits harder, on top of the other multipliers', () => {
    const { spawn, play, shots } = createField();
    const enemy = spawn('spitter', 0, 150, { isElite: true, healthMultiplier: 1.4, projectileSpeedMultiplier: 1.15 });
    const { stats, hitRadius } = EnemyTypes.spitter;
    assert.equal(enemy.state.isElite, true);
    assert.ok(Math.abs(enemy.state.maxHealth - stats.health * 2.5 * 1.4) <= 1);
    const { appearance } = enemy.body;
    assert.deepEqual([appearance.isElite, appearance.scale, appearance.radius], [true, 1.4, hitRadius * 1.4]);
    play(3000);
    assert.equal(shots[0].damage, stats.damage + 5);
    assert.ok(Math.abs(shots[0].speed - stats.projectileSpeed * 1.15) < 1e-9);
});

test('each death is announced once, with its origin', () => {
    const { spawn, play, enemies, hit } = createField();
    const deaths = [];
    const stop = enemies.onEnemyDeath(death => deaths.push(death));
    const enemy = spawn('hopper', 0, 1000, { isElite: true, groupId: 'camp', slot: 'a' });
    const { x, z } = enemy.body.position;
    hit(enemy.body, 1000);
    play(200);
    assert.deepEqual(JSON.parse(JSON.stringify(deaths)), [{ type: 'hopper', position: { x, y: 0, z }, isElite: true, groupId: 'camp', chunk: 'field', slot: 'a', isServant: false }]);
    // The dead enemy of a reloaded chunk is remembered in silence.
    enemies.deleteEnemyChunk('field');
    enemies.spawnEnemy({ type: 'hopper', position: { x, y: 0, z }, chunk: 'field', slot: 'a' });
    play(200);
    assert.equal(deaths.length, 1);
    stop();
    hit(spawn('blob', 0, 1000).body, 1000);
    play(200);
    assert.equal(deaths.length, 1);
});

test('a contact attack leaves the player room to move', () => {
    const { player, spawn, play } = createField();
    const enemy = spawn('hopper', 0, 80);
    let closest = Infinity;
    play(6000, () => closest = Math.min(closest, distance(enemy.body.position, player.position)));
    assert.ok(player.hits.length > 1);
    assert.ok(closest >= EnemyTypes.hopper.hitRadius + playerConfig.hitRadius - 1e-6, `${closest}`);
});
