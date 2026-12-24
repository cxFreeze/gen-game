import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';
import { createModelShapes } from './model-shapes.mjs';

const shapes = createModelShapes();
const frame = 16;
const far = { x: 5000, y: 0, z: 0 };

// Loaded together so that every module shares the same configuration and random seed.
const modules = new Map();
const load = path => loadTypeScript(`../src/game/${path}.ts`, {}, {}, modules);
const { Random } = load('math/random');
Random.setSeed('loot');
const forest = load('gameplay/world/biomes').Biomes.biomes[load('gameplay/world/world-types').BiomeType.forest];
forest.items = forest.items.filter(({ isGroundCover }) => !isGroundCover);
const { Game } = load('gameplay/game');
const { Player } = load('gameplay/player/player');
const { computePlayerStats } = load('gameplay/player/player-stats');
const { playerConfig } = load('gameplay/player/player-config');
const { EnemySystem } = load('gameplay/enemies/enemy-system');
const { ProjectileSystem } = load('gameplay/projectiles/projectile-system');
const { StatusEffects } = load('gameplay/combat/status-effects');
const { Inventory } = load('gameplay/items/inventory');
const { drawItems } = load('gameplay/items/item-draw');
const { itemDefinitions, itemIds } = load('gameplay/items/item-definitions');
const { ChestLootTable, drawEnemyLoot, enemyLoot } = load('gameplay/loot/loot-tables');
const { LootSystem } = load('gameplay/loot/loot-system');
const { createPlayerProfile } = load('gameplay/progression/player-profile');

const plain = value => JSON.parse(JSON.stringify(value));
const almost = (actual, expected, label, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} instead of ${expected}`);
const values = { 'crystal-1': 1, 'crystal-5': 5, 'crystal-20': 20 };
const countCrystals = kinds => kinds.reduce((sum, kind) => sum + (values[kind] ?? 0), 0);

function createCharacterBody(name, position) {
    const body = {
        name,
        position: { ...position },
        rotation: 0,
        translate: (x, z) => body.position = { x: body.position.x + x, y: 0, z: body.position.z + z },
        setPosition: next => body.position = { ...next },
        hasLineOfSight: () => false,
        isOverlappingEnemy: () => false,
        setPassingThroughEnemies() {},
        present: state => body.state = state,
        showDamage() {},
        showRecovery() {},
        showDeath() {},
        dispose() {},
    };
    return body;
}

function createView() {
    const view = {
        worldAssetShapes: shapes,
        enemies: [],
        projectiles: [],
        chests: [],
        pickups: [],
        /** Distance to the obstacles after a change of direction. */
        measuredDistance: Infinity,
        createPlayer: position => createCharacterBody('player', position),
        createEnemy(name, appearance, position) {
            const body = createCharacterBody(name, position);
            view.enemies.push(body);
            return body;
        },
        createProjectile(id, infos) {
            const body = {
                infos, position: { ...infos.shooterPosition }, obstacleDistance: Infinity, impacts: 0, explosions: 0, measures: 0, isDisposed: false,
                setPosition: position => body.position = position,
                measureObstacleDistance() {
                    body.measures++;
                    return view.measuredDistance;
                },
                showImpact: () => body.impacts++,
                showExplosion: () => body.explosions++,
                dispose: () => body.isDisposed = true,
            };
            view.projectiles.push(body);
            return body;
        },
        createPickup(id, kind) {
            const pickup = { kind, isDisposed: false, collections: 0, present: position => pickup.position = position, showCollection: () => pickup.collections++, dispose: () => pickup.isDisposed = true };
            view.pickups.push(pickup);
            return pickup;
        },
        createNpc: () => ({ rotation: 0, dispose() {} }),
        createChest(id, kind, position) {
            const chest = { kind, position, openings: 0, isDisposed: false, open: () => chest.openings++, dispose: () => chest.isDisposed = true };
            view.chests.push(chest);
            return chest;
        },
        isEnemySpaceAvailable: () => true,
        initializeWorld() {},
        loadChunk() {},
        unloadChunk: (_chunk, onUnloaded, shouldUnload) => shouldUnload() && onUnloaded(),
    };
    return view;
}

/** A field without scenery: the player, enemies and projectiles only. */
function createField(items = [], random = () => 0.99) {
    const view = createView();
    let time = 10000;
    const projectiles = new ProjectileSystem(view, () => time);
    const player = new Player(createCharacterBody('player', far), projectiles, undefined, random);
    const inventory = new Inventory(() => player.setStatModifiers(inventory.modifiers));
    items.forEach(item => assert.equal(inventory.add(item), true));
    const enemies = new EnemySystem(player, projectiles, view);
    let slot = 0;
    const spawn = (x, z, type = 'brute') => {
        enemies.spawnEnemy({ type, position: { x: far.x + x, y: 0, z }, chunk: 'field', slot: `${slot++}` });
        const { name } = view.enemies.at(-1);
        return { get state() {
            return enemies.getDebugEnemies().find(({ id }) => id === name);
        } };
    };
    const shoot = (aimDirection = 0) => {
        time += 10000;
        player.update({ aimDirection, isFiring: true }, frame);
        return view.projectiles.splice(0);
    };
    const fly = duration => {
        for (let elapsed = 0; elapsed < duration; elapsed += frame) {
            projectiles.update(player, enemies, frame);
        }
    };
    const play = duration => {
        for (let elapsed = 0; elapsed < duration; elapsed += frame) {
            enemies.updateEnemies(frame);
        }
    };
    return { view, player, enemies, inventory, spawn, shoot, fly, play };
}

const lost = enemy => enemy.state.maxHealth - enemy.state.health;

/** A whole game, in the field far from the village. */
function createGame(profile = createPlayerProfile()) {
    const view = createView();
    const game = new Game(view, profile);
    const wait = (duration = frame, commands = {}) => {
        for (let elapsed = 0; elapsed < duration; elapsed += frame) {
            game.update({ aimDirection: 0, ...commands }, frame);
        }
    };
    game.send({ type: 'debugSetInvincible', isInvincible: true });
    const goTo = ({ x, y }) => {
        game.send({ type: 'debugTeleport', x, y });
        wait();
        game.update({ aimDirection: 0 }, 5000);
    };
    return { game, view, wait, goTo, ui: () => game.getUiSnapshot(), debug: () => game.getDebugSnapshot() };
}

test('enemies drop their crystals, and hearts as often as announced', () => {
    const random = Random.createSource('enemy-drops');
    const draw = (situation, count = 40000) => {
        const counts = { heart: 0, 'half-heart': 0, 'shield-shard': 0 };
        for (let index = 0; index < count; index++) {
            const loot = drawEnemyLoot({ type: 'blob', isElite: false, playerHealth: 30, heartChance: 1, ...situation }, random);
            assert.equal(countCrystals(loot), enemyLoot.crystals[situation.type ?? 'blob'] * (situation.isElite ? 3 : 1));
            loot.filter(kind => kind in counts).forEach(kind => counts[kind]++);
        }
        return { heart: counts.heart / count, half: counts['half-heart'] / count, shard: counts['shield-shard'] / count };
    };
    const usual = draw({});
    almost(usual.heart, 0.03, 'heart', 0.005);
    almost(usual.half, 0.08, 'half heart', 0.007);
    const weak = draw({ playerHealth: 10 });
    almost(weak.heart, 0.06, 'heart at low health', 0.007);
    almost(weak.half, 0.16, 'half heart at low health', 0.01);
    almost(draw({ heartChance: 1.5 }).half, 0.12, 'half heart with a clover', 0.01);
    const elite = draw({ type: 'brute', isElite: true });
    almost(elite.heart + elite.shard, 1.03, 'an elite always leaves a heart or a shard', 0.005);
});

test('chests respect their proportions and the guarantees of the iron ones', () => {
    const random = Random.createSource('chests');
    const wood = { heart: 0, 'shield-shard': 0 };
    const count = 20000;
    for (let index = 0; index < count; index++) {
        const { pickups, itemCount } = new ChestLootTable(random).draw('wood', true);
        assert.equal(itemCount, 0);
        const crystals = countCrystals(pickups);
        assert.ok(crystals >= 5 && crystals <= 25);
        pickups.filter(kind => kind in wood).forEach(kind => wood[kind]++);
    }
    almost(wood.heart / count, 0.6, 'heart in wood', 0.015);
    almost(wood['shield-shard'] / count, 0.25, 'shard in wood', 0.015);

    let containers = 0;
    let withoutItem = 0;
    const iron = new ChestLootTable(random);
    for (let index = 0; index < count; index++) {
        const { pickups, itemCount } = iron.draw('iron', true);
        assert.ok(index > 0 || itemCount === 1, 'The first iron chest holds an item');
        withoutItem = itemCount > 0 ? 0 : withoutItem + 1;
        assert.ok(withoutItem <= 2, 'Three iron chests in a row without any item');
        containers += pickups.includes('heart-container') ? 1 : 0;
        assert.equal(new ChestLootTable(random).draw('iron', true).itemCount, 1);
        assert.equal(new ChestLootTable(random).draw('gold', true).itemCount, 3);
    }
    assert.ok(containers > 0);
    assert.equal(iron.draw('iron', false).itemCount, 0, 'Nothing is offered once every item is held');
});

test('items are drawn with the same chance, all different, among the available ones', () => {
    const random = Random.createSource('items');
    const counts = Object.fromEntries(itemIds.map(item => [item, 0]));
    const count = 36000;
    for (let index = 0; index < count; index++) {
        counts[drawItems(1, () => true, random)[0]]++;
    }
    itemIds.forEach(item => almost(counts[item] / count, 1 / 18, item, 0.006));
    for (let index = 0; index < 500; index++) {
        assert.equal(new Set(drawItems(3, () => true, random)).size, 3);
    }
    assert.deepEqual(plain(drawItems(3, item => item === 'overclock', random)), ['overclock']);
    assert.deepEqual(plain(drawItems(3, () => false, random)), []);
});

test('the 18 items are held once each, and the statistics keep their limits', () => {
    const inventory = new Inventory(() => {});
    assert.equal(itemIds.length, 18);
    for (const item of itemIds) {
        assert.equal(inventory.has(item), false);
        assert.equal(inventory.add(item), true);
        assert.equal(inventory.has(item), true);
        assert.equal(inventory.add(item), false);
    }
    assert.deepEqual(plain(inventory.items.map(({ id }) => id)), plain(itemIds));
    for (let index = 0; index < 20; index++) {
        inventory.addHeartContainer();
    }
    const base = playerConfig.stats;
    const stats = computePlayerStats(base, inventory.modifiers);
    assert.equal(stats.health, playerConfig.limits.maxHealth);
    assert.equal(stats.damage, 14);
    assert.equal(stats.projectileCount, 2);
    assert.equal(stats.firingSpeed, 1, 'Firing no longer slows the player down');
    assert.equal(stats.shieldCapacity, 10);
    assert.equal(stats.piercing, 2);
    almost(stats.criticalChance, 0.2, 'critical chance');
    almost(base.rollCooldown / stats.rollCooldown, 1.15, 'speed of the recharge of the roll');
});

test('the statistics published to the interface follow the items', () => {
    const { game, ui } = createGame();
    const before = plain(ui().hud.stats);
    assert.deepEqual(before, { damage: 10, fireRate: 2, speed: 85, range: 250, criticalChance: 0, shieldCapacity: 0 });
    for (const item of ['heavy-slugs', 'oiled-bolt', 'light-stock', 'long-barrel', 'hollow-points', 'reinforced-plate']) {
        game.send({ type: 'debugGiveItem', item });
    }
    const { speed, ...stats } = plain(ui().hud.stats);
    assert.deepEqual(stats, { damage: 14, fireRate: 2.5, range: 312.5, criticalChance: 0.2, shieldCapacity: 10 });
    almost(speed, 93.5, 'speed');
});

test('no item takes anything from the player', () => {
    for (const item of itemIds) {
        for (const { stat, add = 0, multiply = 1 } of itemDefinitions[item]) {
            assert.ok(add >= 0, `${item}: ${stat}`);
            assert.ok(stat === 'rollCooldown' ? multiply <= 1 : multiply >= 1, `${item}: ${stat}`);
        }
    }
});

test('burn, poison and cold do what is announced', () => {
    const deal = (effects, duration) => {
        let damage = 0;
        for (let elapsed = 0; elapsed < duration; elapsed += 20) {
            damage += effects.update(20);
        }
        return damage;
    };
    const burn = new StatusEffects();
    burn.apply({ burn: 1 });
    assert.equal(burn.mainKind, 'burn');
    assert.equal(deal(burn, 5000), 12, '4 points per second for 3 seconds');
    assert.equal(burn.mainKind, null);
    burn.apply({ burn: 5 });
    assert.equal(deal(burn, 5000), 36, 'No more than 3 charges');

    const poison = new StatusEffects();
    poison.apply({ poison: 1 });
    assert.equal(deal(poison, 8000), 12, '2 points per second for 6 seconds');
    poison.apply({ poison: 9 });
    assert.equal(deal(poison, 8000), 60, 'No more than 5 charges');

    const cold = new StatusEffects();
    cold.apply({ frost: 1 });
    assert.equal(cold.speedMultiplier, 0.65);
    cold.apply({ frost: 2 });
    assert.equal(cold.isFrozen, false);
    cold.apply({ frost: 1 });
    assert.equal(cold.speedMultiplier, 0);
    deal(cold, 1220);
    assert.equal(cold.isFrozen, false);
    cold.apply({ frost: 8 });
    assert.equal(cold.isFrozen, false, 'A thawed enemy resists for a while');
    deal(cold, 4100);
    cold.apply({ frost: 4 });
    assert.equal(cold.isFrozen, true);
});

test('shots give their effects, which hurt over time and spread when the enemy dies poisoned', () => {
    const { spawn, shoot, fly, play } = createField(['ember-rounds', 'venom-rounds', 'frost-rounds']);
    const target = spawn(0, 60);
    const neighbor = spawn(30, 80, 'spiker');
    const [shot] = shoot();
    assert.equal(shot.infos.style, 'fire');
    assert.equal(shoot()[0].infos.style, 'poison');
    fly(600);
    assert.equal(lost(target), 20);
    assert.deepEqual(plain(target.state.effects), { burn: 2, poison: 2, isChilled: true, isFrozen: false });
    play(8000);
    // Two charges of each: 2 × 12 of burn and 2 × 12 of poison.
    assert.equal(lost(target), 68);

    const field = createField(['venom-rounds']);
    const weak = field.spawn(0, 60, 'hopper');
    const close = field.spawn(30, 80, 'spiker');
    const distant = field.spawn(200, 60, 'spiker');
    field.shoot();
    field.shoot();
    field.fly(600);
    field.play(frame);
    assert.equal(weak.state, undefined, 'The weak enemy is dead');
    assert.equal(close.state.effects.poison, 1);
    assert.equal(distant.state.effects.poison, 0);
    assert.equal(neighbor.state.effects.poison, 0);
});

test('a shot spreads its projectiles, weaker one by one, and can be critical', () => {
    const { shoot } = createField(['twin-barrel']);
    const shots = shoot();
    assert.equal(shots.length, 2);
    const spread = 8 * Math.PI / 180;
    shots.forEach(({ infos }, index) => {
        almost(infos.direction, (index - 0.5) * spread, 'direction');
        almost(infos.damage, 7, 'damage');
    });
    assert.equal(createField(['hollow-points'], () => 0.19).shoot()[0].infos.damage, 20);
    assert.equal(createField(['hollow-points'], () => 0.21).shoot()[0].infos.damage, 10);
});

test('a shot can leave twice, with every projectile, for a single firing cooldown', () => {
    const { player, view, shoot } = createField(['overclock', 'twin-barrel'], () => 0.19);
    const shots = shoot();
    assert.equal(shots.length, 4);
    assert.equal(new Set(shots.map(({ infos }) => infos.direction)).size, 4, 'Every projectile can be seen');
    shots.forEach(({ infos }) => almost(infos.damage, 7, 'damage'));
    player.update({ aimDirection: 0, isFiring: true }, frame);
    assert.equal(view.projectiles.length, 0);
    assert.equal(createField(['overclock'], () => 0.21).shoot().length, 1);
    assert.equal(createField([], () => 0).shoot().length, 1);
});

test('a piercing projectile hits two more enemies, and each one once', () => {
    const { spawn, shoot, fly } = createField(['piercing-rounds']);
    const line = [60, 100, 140, 180].map(z => spawn(0, z));
    const [body] = shoot();
    fly(2000);
    assert.deepEqual(line.map(lost), [10, 10, 10, 0]);
    assert.equal(body.isDisposed, true);
});

test('a ricochet goes to a close enemy, weaker, and looks for the obstacles of its new way', () => {
    const start = measuredDistance => {
        const field = createField(['ricochet']);
        field.view.measuredDistance = measuredDistance;
        const enemies = [field.spawn(0, 100), field.spawn(80, 100), field.spawn(0, 230)];
        const [body] = field.shoot();
        field.fly(3000);
        assert.equal(body.measures, 1);
        return enemies.map(lost);
    };
    assert.deepEqual(start(Infinity), [10, 7, 0]);
    assert.deepEqual(start(20), [10, 0, 0], 'A wall protects the second enemy');
});

test('a ricochet picks the closest enemy, within 120 only', () => {
    const start = (...others) => {
        const { spawn, shoot, fly } = createField(['ricochet']);
        const enemies = [spawn(0, 100), ...others.map(([x, z]) => spawn(x, z))];
        shoot();
        fly(3000);
        return enemies.map(lost);
    };
    assert.deepEqual(start([100, 100], [-60, 100]), [10, 0, 7]);
    // The projectile bounces before the center of the first enemy, about 20 closer to the player.
    assert.deepEqual(start([-105, 90]), [10, 7]);
    assert.deepEqual(start([-130, 90]), [10, 0]);
});

test('an explosion hurts the enemies around the impact, but not twice the one that is hit', () => {
    const { spawn, shoot, fly } = createField(['explosive-tips']);
    const target = spawn(0, 100);
    const close = spawn(30, 110);
    const distant = spawn(120, 100);
    const [body] = shoot();
    fly(2000);
    assert.deepEqual([target, close, distant].map(lost), [10, 5, 0]);
    assert.equal(body.explosions, 1);
});

test('a homing projectile turns to a close enemy, no faster than its limit', () => {
    const start = items => {
        const field = createField(items);
        const enemy = field.spawn(45, 130);
        const [body] = field.shoot();
        let previous = { ...body.position };
        let direction = 0;
        let turn = 0;
        while (!body.isDisposed) {
            field.fly(frame);
            const next = Math.atan2(body.position.x - previous.x, body.position.z - previous.z);
            if (body.position.x !== previous.x || body.position.z !== previous.z) {
                turn = Math.max(turn, Math.abs(next - direction));
                direction = next;
            }
            previous = { ...body.position };
        }
        return { damage: lost(enemy), turn };
    };
    assert.equal(start([]).damage, 0);
    const { damage, turn } = start(['homing-feathers']);
    assert.equal(damage, 10);
    assert.ok(turn <= 3.01 * Math.PI / 180, `${turn} in one turn of 50 ms`);
});

test('homing turns at 60 degrees per second', () => {
    const field = createField(['homing-feathers']);
    // On the side: the turn does not catch up with its direction.
    field.spawn(90, 110);
    const [body] = field.shoot();
    const duration = 15 * frame;
    field.fly(duration);
    const before = { ...body.position };
    field.fly(frame);
    const direction = Math.atan2(body.position.x - before.x, body.position.z - before.z);
    almost(direction * 180 / Math.PI, 60 * (duration + frame) / 1000, 'direction', 3.5);
});

test('the rifle shows what the items add to it, with the newest element only', () => {
    const getAccessories = (...items) => plain(createField(items).inventory.rifleAccessories);
    assert.deepEqual(getAccessories('heavy-slugs'), []);
    assert.deepEqual(getAccessories('ember-rounds', 'long-barrel', 'frost-rounds', 'twin-barrel'), ['second-barrel', 'scope', 'ice-canister']);
    assert.deepEqual(getAccessories('venom-rounds'), ['poison-canister']);
});

test('a crystal flies to the player and goes to the profile at once', () => {
    const { game, view, wait, goTo, ui, debug } = createGame({ ...createPlayerProfile(), crystals: 7 });
    goTo({ x: 3000, y: 3000 });
    game.send({ type: 'debugSpawnPickup', pickup: 'crystal-20', distance: 100 });
    wait(2000);
    assert.equal(ui().profile.crystals, 7, 'It is too far to be attracted');
    game.send({ type: 'debugSpawnPickup', pickup: 'crystal-5', distance: 55 });
    wait(1500);
    assert.equal(ui().profile.crystals, 12);
    assert.equal(ui().hud.crystals, 12);
    assert.deepEqual(plain(debug().pickups.map(({ kind }) => kind)), ['crystal-20']);
    assert.deepEqual([view.pickups[1].isDisposed, view.pickups[1].collections], [true, 1]);
    goTo({ x: -3000, y: -3000 });
    assert.deepEqual([view.pickups[0].isDisposed, view.pickups[0].collections], [true, 0], 'A pickup disappears with its chunk');
});

test('a heart waits on the ground until it is useful, and a container adds a full heart', () => {
    const { game, wait, goTo, ui, debug } = createGame();
    goTo({ x: 3000, y: 3000 });
    const { maxHealth } = ui().hud;
    game.send({ type: 'debugSpawnPickup', pickup: 'half-heart', distance: 5 });
    wait(1000);
    assert.equal(debug().pickups.length, 1);
    game.send({ type: 'debugSpawnPickup', pickup: 'heart-container', distance: 5 });
    wait(1000);
    assert.deepEqual([ui().hud.health, ui().hud.maxHealth], [maxHealth + 10, maxHealth + 10]);
    assert.equal(debug().pickups.length, 1);
    game.send({ type: 'debugSpawnPickup', pickup: 'shield-shard', distance: 5 });
    wait(1000);
    assert.equal(ui().hud.shield, 10);
});

test('a chest opens once with the key, then offers its items until one is taken', () => {
    const { game, view, wait, goTo, ui, debug } = createGame();
    goTo({ x: 3000, y: 3000 });
    game.send({ type: 'debugSpawnChest', chest: 'gold', distance: 30 });
    const chest = view.chests.at(-1);
    wait(1000);
    assert.equal(ui().hud.prompt, 'open');
    assert.equal(chest.openings, 0);
    game.takeEvents();
    wait(frame, { interactPressed: true });
    assert.equal(chest.openings, 1);
    assert.deepEqual(plain(game.takeEvents()), [{ type: 'chest-opened', chest: 'gold' }]);
    assert.ok(view.pickups.length > 0);
    wait(1000, { interactPressed: true });
    assert.equal(chest.openings, 1);
    assert.equal(ui().hud.prompt, null);

    const { interaction } = ui();
    assert.equal(interaction.kind, 'item');
    assert.equal(interaction.items.length, 3);
    game.send({ type: 'takeItem', index: 3 });
    assert.equal(ui().interaction.kind, 'item', 'An unknown choice changes nothing');
    game.send({ type: 'takeItem', index: 1 });
    assert.equal(ui().interaction, null);
    const item = interaction.items[1].id;
    assert.deepEqual(plain(ui().hud.items), [{ id: item }]);
    assert.deepEqual(plain(game.takeEvents()), [{ type: 'item-obtained', item }]);

    goTo({ x: -3000, y: -3000 });
    goTo({ x: 3000, y: 3000 });
    assert.equal(view.chests.filter(({ kind, position }) => kind === 'gold' && position.x === chest.position.x).length, 1, 'An open chest never comes back');
    assert.equal(debug().chests.find(({ kind }) => kind === 'gold').isOpen, true);
});

test('the items of a chest can be left: they are lost, and the chest stays open', () => {
    const { game, view, wait, goTo, ui } = createGame();
    goTo({ x: 3000, y: 3000 });
    game.send({ type: 'declineItem' });
    game.send({ type: 'debugSpawnChest', chest: 'gold', distance: 30 });
    const chest = view.chests.at(-1);
    wait(1000);
    wait(frame, { interactPressed: true });
    wait(1000);
    assert.equal(ui().interaction.kind, 'item');
    game.takeEvents();
    game.send({ type: 'declineItem' });
    assert.equal(ui().interaction, null);
    assert.deepEqual(plain(ui().hud.items), []);
    assert.deepEqual(plain(game.takeEvents()), []);
    game.send({ type: 'takeItem', index: 0 });
    assert.deepEqual(plain(ui().hud.items), [], 'Nothing is left to take');
    wait(1000, { interactPressed: true });
    assert.equal(chest.openings, 1);
    assert.equal(ui().interaction, null);
});

test('an item is never offered twice, by two chests in a row nor once held', () => {
    const { game, wait, goTo, ui } = createGame();
    goTo({ x: 3000, y: 3000 });
    for (let chest = 0; chest < 5; chest++) {
        game.send({ type: 'debugSpawnChest', chest: 'gold', distance: 200 });
    }
    wait(1000);
    for (let chest = 0; chest < 5; chest++) {
        game.send({ type: 'debugOpenChest' });
    }
    const offered = [];
    for (let offer = 0; offer < 5; offer++) {
        wait(1000);
        const ids = ui().interaction.items.map(({ id }) => id);
        assert.equal(ids.length, 3);
        offered.push(...ids);
        game.send({ type: 'takeItem', index: 0 });
    }
    assert.equal(new Set(offered).size, 15);

    // An item obtained elsewhere leaves the offer that waits.
    game.send({ type: 'debugSpawnChest', chest: 'gold', distance: 200 });
    wait(1000);
    game.send({ type: 'debugOpenChest' });
    wait(1000);
    const [first, ...others] = ui().interaction.items.map(({ id }) => id);
    assert.equal(ui().hud.items.some(({ id }) => id === first), false);
    game.send({ type: 'debugGiveItem', item: first });
    assert.deepEqual(plain(ui().interaction.items.map(({ id }) => id)), plain(others));
    game.send({ type: 'declineItem' });

    for (let index = 0; index < 18; index++) {
        game.send({ type: 'debugGiveRandomItem' });
    }
    assert.equal(new Set(ui().hud.items.map(({ id }) => id)).size, 18);
    assert.equal(ui().hud.items.length, 18);
    for (const chest of ['gold', 'iron']) {
        game.send({ type: 'debugSpawnChest', chest, distance: 200 });
        wait(1000);
        game.send({ type: 'debugOpenChest' });
        wait(1000);
        assert.equal(ui().interaction, null, 'Nothing is left to offer');
    }
});

test('with a first-aid kit, some of the defeated enemies restore half a heart', () => {
    const defeat = (items, count) => {
        const { view, player, inventory } = createField(items);
        const loot = new LootSystem(view, player, inventory, () => 'field', () => [], { addCrystals() {}, canOfferItem: () => true, offerItems() {}, onEvent() {} });
        let recoveries = 0;
        for (let index = 0; index < count; index++) {
            player.takeDamage(10);
            const { health } = player;
            loot.onEnemyDeath({ type: 'blob', isElite: false, isServant: false, position: far });
            assert.ok(player.health === health || player.health === health + 5);
            recoveries += player.health > health ? 1 : 0;
            player.heal(100);
            player.update({ aimDirection: 0 }, 1000);
        }
        return recoveries / count;
    };
    almost(defeat(['first-aid-kit'], 8000), 0.05, 'chance', 0.01);
    assert.equal(defeat([], 200), 0);
});

test('a peaceful hamlet has a wooden chest, and a cleared camp an iron one that holds an item', () => {
    const { game, view, wait, goTo, ui, debug } = createGame();
    const hamlet = debug().places.find(({ kind, status }) => kind === 'hamlet' && status === 'peaceful');
    goTo({ x: hamlet.x + 100, y: hamlet.y });
    assert.equal(view.chests.at(-1).kind, 'wood');
    goTo({ x: -hamlet.x, y: -hamlet.y });
    goTo({ x: hamlet.x + 100, y: hamlet.y });
    assert.equal(debug().chests.filter(({ kind, isVisible }) => kind === 'wood' && isVisible).length >= 1, true, 'A closed chest comes back');

    const camp = debug().places.find(({ kind }) => kind === 'camp');
    goTo(camp);
    assert.equal(debug().chests.some(({ kind }) => kind === 'iron'), false);
    game.send({ type: 'debugKillEnemies', radius: 600 });
    wait(100);
    const iron = debug().chests.filter(({ kind }) => kind === 'iron');
    assert.equal(iron.length, 1);
    goTo(iron[0]);
    wait(1500);
    assert.equal(debug().chests.find(({ kind }) => kind === 'iron').isOpen, true, 'Walking on a chest opens it');
    assert.equal(ui().interaction.items.length, 1);
});

test('debug commands refuse what they do not know', () => {
    const { game, wait, ui, debug } = createGame();
    game.send({ type: 'debugGiveItem', item: 'toString' });
    game.send({ type: 'debugAddCrystals', amount: NaN });
    game.send({ type: 'debugSpawnPickup', pickup: 'sword' });
    game.send({ type: 'debugSpawnChest', chest: 'silver' });
    game.send({ type: 'debugAddCrystals', amount: 100 });
    game.send({ type: 'debugGiveRandomItem' });
    game.send({ type: 'debugGiveItem', item: 'reinforced-plate' });
    wait();
    assert.equal(ui().profile.crystals, 100);
    const { length } = ui().hud.items;
    assert.ok(ui().hud.items.some(({ id }) => id === 'reinforced-plate'));
    game.send({ type: 'debugGiveItem', item: 'reinforced-plate' });
    assert.equal(ui().hud.items.length, length, 'An item is held once');
    assert.ok(debug().player.stats.shieldCapacity >= 10);
    assert.equal(debug().pickups.length, 0);
});
