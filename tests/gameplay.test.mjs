import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { cwd } from 'node:process';
import test from 'node:test';
import ts from 'typescript';
import { CharacterState } from '../src/game/gameplay/characters/character-state.ts';
import { getPlayerMovement } from '../src/game/gameplay/player/player-movement.ts';
import { playerConfig } from '../src/game/gameplay/player/player-config.ts';
import { ProjectileTrajectory } from '../src/game/gameplay/projectiles/projectile-trajectory.ts';
import { isInWorldBounds, isInChunkBounds } from '../src/game/gameplay/world/world-bounds.ts';

test('damage, healing, death, and firing cooldowns work without a rendered character', () => {
    const state = new CharacterState(() => playerConfig.stats);
    state.takeDamage(25);
    assert.equal(state.health, playerConfig.stats.health - 25);
    state.heal(100);
    assert.equal(state.health, playerConfig.stats.health);
    assert.equal(state.canFire(1000, false), false);
    assert.equal(state.canFire(1000), true);
    assert.equal(state.canFire(1500), false);
    assert.equal(state.canFire(1501), true);
    state.takeDamage(200);
    assert.equal(state.health, 0);
    assert.equal(state.isDead, true);
    state.heal(100);
    assert.equal(state.health, 0);
    assert.equal(state.canFire(5000), false);
});

test('health follows a maximum that changes during a run', () => {
    let health = 40;
    const state = new CharacterState(() => ({ ...playerConfig.stats, health }));
    health = 60;
    assert.equal(state.health, 40, 'A higher maximum does not heal by itself');
    state.heal(100);
    assert.equal(state.health, 60);
    health = 50;
    assert.equal(state.health, 50);
});

test('movement preserves speed diagonally and cancels opposing inputs', () => {
    const idle = { forwardPressed: false, backwardsPressed: false, leftPressed: false, rightPressed: false };
    assert.equal(getPlayerMovement(idle, 85, 1000), null);
    assert.equal(getPlayerMovement({ ...idle, forwardPressed: true, backwardsPressed: true }, 85, 1000), null);
    assert.equal(getPlayerMovement({ ...idle, leftPressed: true, rightPressed: true }, 85, 1000), null);
    const forward = getPlayerMovement({ ...idle, forwardPressed: true }, 85, 1000);
    assert.deepEqual(forward, { x: 0, z: 85, direction: 'back' });
    const diagonal = getPlayerMovement({ ...idle, forwardPressed: true, leftPressed: true }, 85, 1000);
    assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 85) < 1e-10);
    assert.equal(diagonal.direction, 'front-left');
    const sideways = getPlayerMovement({ ...idle, forwardPressed: true, backwardsPressed: true, rightPressed: true }, 85, 500);
    assert.deepEqual(sideways, { x: -42.5, z: 0, direction: 'right' });
});

test('trajectory captures getter-based coordinates and stops at range or an obstacle', () => {
    let originX = 10;
    const origin = { get x() {
 return originX; 
}, get y() {
 return 4; 
}, get z() {
 return 20; 
} };
    const infos = { speed: 2, direction: Math.PI / 2, damage: 10, range: 120 };
    const trajectory = new ProjectileTrajectory(infos, origin, Infinity);
    originX = 999;
    trajectory.advance(200);
    trajectory.advance(300);
    assert.ok(Math.abs(trajectory.position.x - 40) < 1e-10);
    assert.equal(trajectory.position.y, 4);
    assert.ok(Math.abs(trajectory.position.z - 20) < 1e-10);
    assert.equal(trajectory.hasReachedLimit, false);
    trajectory.advance(1499);
    assert.equal(trajectory.hasReachedLimit, false);
    trajectory.advance(100);
    assert.equal(trajectory.hasReachedLimit, true);
    assert.ok(Math.abs(trajectory.position.x - 130) < 1e-10, 'The last step ends exactly at the range');
    originX = 10;
    const blocked = new ProjectileTrajectory(infos, origin, 25);
    blocked.advance(500);
    assert.equal(blocked.hasReachedLimit, true);
    assert.ok(Math.abs(blocked.position.x - 35) < 1e-10);
});

test('world and chunk boundaries keep their strict edge semantics', () => {
    const strip = { length: 100, height: 40 };
    assert.equal(isInWorldBounds(49, -19, strip), true);
    assert.equal(isInWorldBounds(50, 0, strip), false);
    assert.equal(isInWorldBounds(0, -20, strip), false);
    assert.equal(isInChunkBounds({ minX: -49, maxX: 49, minY: -49, maxY: 49 }, 0, 0, 100), true);
    assert.equal(isInChunkBounds({ minX: -50, maxX: 49, minY: -49, maxY: 49 }, 0, 0, 100), false);
});

test('all gameplay and math modules type-check independently without browser APIs', () => {
    function sources(directory) {
        return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
            const file = path.join(directory, entry.name);
            return entry.isDirectory() ? sources(file) : file.endsWith('.ts') ? [file] : [];
        });
    }
    const roots = [...sources('src/game/gameplay'), ...sources('src/game/math')];
    const program = ts.createProgram(roots, {
        noEmit: true,
        strict: true,
        skipLibCheck: true,
        types: [],
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        lib: ['lib.es2022.d.ts'],
    });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCanonicalFileName: file => file,
        getCurrentDirectory: cwd,
        getNewLine: () => '\n',
    }));
});
