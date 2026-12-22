import assert from 'node:assert/strict';
import test from 'node:test';
import { computed, Injector, runInInjectionContext, signal } from '@angular/core';
import { loadTypeScript } from './load-typescript.mjs';

const { createPlayerProfile } = loadTypeScript('../src/game/gameplay/progression/player-profile.ts');
const { en } = loadTypeScript('../src/app/core/i18n/translations/en.ts');
const angular = { computed, signal, Service: () => target => target };

function createLoadingStore() {
    const { GameUiService } = loadTypeScript('../src/app/features/gameplay/game-ui.service.ts', {
        '@angular/core': angular,
    }, { Error });
    return new GameUiService();
}

test('loading errors remain visible and cannot be overwritten by a late ready notification', () => {
    const store = createLoadingStore();
    store.failLoading(new Error('asset unavailable'));
    assert.equal(store.isLoading(), false);
    assert.equal(store.hasLoadingOverlay(), true);
    assert.equal(store.loadingError(), 'asset unavailable');
    store.finishLoading();
    assert.equal(store.status(), 'error');
    store.initialize();
    assert.equal(store.status(), 'loading');
    assert.equal(store.loadingError(), null);
    store.finishLoading();
    assert.equal(store.status(), 'ready');
    assert.equal(store.hasLoadingOverlay(), false);
    assert.equal(store.state.set, undefined);
});

test('unknown startup failures have a useful message', () => {
    const store = createLoadingStore();
    store.failLoading(null);
    assert.equal(store.status(), 'error');
    assert.equal(store.loadingError(), '', 'The menu shows its translated message without a technical detail');
    assert.ok(en['loading.failed'].length > 0);
});

function createUiSnapshot({ health = 0, maxHealth = 0, status = 'playing', crystals = 0 } = {}) {
    return {
        hud: { health, maxHealth, shield: 0, rollCharge: 1, crystals, items: [], boss: null, prompt: null },
        runState: { status },
        interaction: null,
        profile: { ...createPlayerProfile(), crystals },
    };
}

function createDebugService(engine) {
    const engineToken = {};
    const { DebugPanelService } = loadTypeScript('../src/app/features/debug/debug-panel.service.ts', {
        '@angular/core': { ...angular, inject: token => token === engineToken ? engine : undefined },
        '../../core/game-runtime/game-runtime.service': { GameRuntimeService: engineToken },
    });
    return new DebugPanelService();
}

function createEngine(t) {
    const observables = loadTypeScript('../src/game/runtime/game-observables.ts');
    const profile = createPlayerProfile();
    const commands = [];
    const runtime = {
        isReady: false,
        debug: {
            toggleCharMesh: () => false,
            toggle3ditems: () => false,
            toggleSkyview: () => true,
        },
        start(canvas, options) {
            assert.equal(options.profile, profile);
            this.dispose();
            this.isReady = true;
            return Promise.resolve();
        },
        dispose() {
            this.isReady = false;
            observables.resetDebugStats();
            observables.resetUiSnapshot();
        },
        send: command => commands.push(command),
    };
    const { GameRuntimeService } = loadTypeScript('../src/app/core/game-runtime/game-runtime.service.ts', {
        '@angular/core': angular,
        '../../../game/runtime/game-runtime': { GameRuntime: runtime },
        '../../../game/runtime/game-observables': observables,
        '../../../game/runtime/menu-runtime': { MenuRuntime: class {} },
        '../../../game/runtime/game-seed': { GameSeed: class {
            value = 'test-session';
        } },
    });
    const injector = Injector.create({ providers: [] });
    t.after(() => {
        if (!injector.destroyed) {
            injector.destroy();
        }
    });
    const engine = runInInjectionContext(injector, () => new GameRuntimeService());
    return { engine, runtime, injector, profile, commands, ...observables };
}

test('debug reads observable telemetry and keeps panel visibility across sessions', async t => {
    const { engine, profile, commands, publishDebugStats } = createEngine(t);
    const debug = createDebugService(engine);
    debug.toggleDuck();
    assert.equal(debug.isDuckVisible(), true);
    engine.createSeed();
    await engine.start({}, profile);
    debug.toggleTrees();
    debug.toggleSkyView();
    assert.equal(debug.areTreesVisible(), false);
    assert.equal(debug.isSkyView(), true);
    debug.toggleInvincibility();
    assert.equal(debug.isInvincible(), true);
    debug.toggleInvincibility();
    debug.toggleInvincibility();
    assert.deepEqual(commands.map(command => command.isInvincible), [true, false, true]);
    debug.togglePanel();
    assert.equal(debug.isVisible(), true);
    const stats = { fps: 60, frameTime: 16.67, worldX: 10.2, worldY: -5.8, meshCount: 25, polygonCount: 90 };
    publishDebugStats(stats);
    stats.fps = 0;
    assert.equal(debug.fps(), 60);
    assert.equal(debug.frameTime(), 16.67);
    assert.equal(debug.worldPosition(), '10 / -6');
    assert.equal(debug.seed(), 'test-session');
    engine.dispose();
    assert.equal(debug.isVisible(), true);
    assert.equal(debug.fps(), 0);
    assert.equal(debug.frameTime(), 0);
    assert.equal(debug.seed(), '');
    assert.equal(debug.areTreesVisible(), true);
    assert.equal(debug.isSkyView(), false);
    assert.equal(debug.isInvincible(), false);
    assert.equal(debug.fps.set, undefined);
    assert.equal(debug.isVisible.set, undefined);
    assert.equal(engine.stats.set, undefined);
    assert.equal(engine.controls.set, undefined);
});

test('statistics have an initial value and reset on restart and disposal', async t => {
    const { engine, runtime, profile, publishDebugStats } = createEngine(t);
    const stats = { fps: 60, frameTime: 16.67, worldX: 1, worldY: 2, meshCount: 3, polygonCount: 4 };
    assert.equal(engine.stats().fps, 0);
    await engine.start({}, profile);
    publishDebugStats(stats);
    assert.equal(engine.stats().fps, 60);
    await engine.start({}, profile);
    assert.equal(engine.stats().fps, 0);
    publishDebugStats(stats);
    assert.equal(engine.stats().fps, 60);
    runtime.dispose();
    assert.equal(engine.stats().fps, 0);
    engine.dispose();
    assert.equal(engine.stats().fps, 0);
});

test('destroying the Angular injector closes the statistics subscription', async t => {
    const { engine, injector, profile, publishDebugStats } = createEngine(t);
    await engine.start({}, profile);
    const stats = { fps: 60, frameTime: 16.67, worldX: 1, worldY: 2, meshCount: 3, polygonCount: 4 };
    publishDebugStats(stats);
    injector.destroy();
    publishDebugStats({ ...stats, fps: 10 });
    assert.equal(engine.stats().fps, 60);
    engine.dispose();
});

test('the HUD reaches Angular without duplicate updates and releases its subscription', t => {
    const { engine, injector, hud$, publishUiSnapshot, resetUiSnapshot } = createEngine(t);
    const updates = [];
    const subscription = hud$.subscribe(hud => updates.push(hud));
    t.after(() => subscription.unsubscribe());
    const getHealth = () => [engine.hud().health, engine.hud().maxHealth];
    assert.deepEqual(getHealth(), [0, 0]);
    publishUiSnapshot(createUiSnapshot({ health: 3, maxHealth: 5 }));
    assert.deepEqual(getHealth(), [3, 5]);
    publishUiSnapshot(createUiSnapshot({ health: 3, maxHealth: 5 }));
    assert.equal(updates.length, 2);
    publishUiSnapshot(createUiSnapshot({ health: 3, maxHealth: 6 }));
    assert.deepEqual(getHealth(), [3, 6]);
    const snapshot = createUiSnapshot({ health: 3, maxHealth: 6 });
    publishUiSnapshot({ ...snapshot, hud: { ...snapshot.hud, items: [{ id: 'long-barrel', count: 1 }] } });
    publishUiSnapshot({ ...snapshot, hud: { ...snapshot.hud, items: [{ id: 'long-barrel', count: 1 }] } });
    assert.equal(updates.length, 4);
    publishUiSnapshot({ ...snapshot, hud: { ...snapshot.hud, items: [{ id: 'long-barrel', count: 2 }] } });
    assert.equal(engine.hud().items[0].count, 2, 'A change inside a list is published');
    resetUiSnapshot();
    assert.deepEqual(getHealth(), [0, 0]);
    publishUiSnapshot(createUiSnapshot({ health: 5, maxHealth: 5 }));
    injector.destroy();
    publishUiSnapshot(createUiSnapshot({ health: 1, maxHealth: 5 }));
    assert.deepEqual(getHealth(), [5, 5]);
    assert.equal(engine.hud.set, undefined);
    engine.dispose();
});

test('the interface mode follows the run state decided by the game and resets on replay and disposal', async t => {
    const { engine, profile, publishUiSnapshot } = createEngine(t);
    assert.equal(engine.mode(), 'playing');
    await engine.start({}, profile);
    publishUiSnapshot(createUiSnapshot({ health: 5, maxHealth: 5 }));
    assert.equal(engine.mode(), 'playing');
    publishUiSnapshot(createUiSnapshot({ health: 0, maxHealth: 5 }));
    assert.equal(engine.mode(), 'playing', 'Health alone does not end a run');
    publishUiSnapshot(createUiSnapshot({ health: 0, maxHealth: 5, status: 'dead' }));
    assert.equal(engine.mode(), 'run-over');
    await engine.start({}, profile);
    assert.equal(engine.mode(), 'playing');
    publishUiSnapshot(createUiSnapshot({ health: 5, maxHealth: 5, status: 'victory' }));
    assert.equal(engine.mode(), 'run-over');
    engine.dispose();
    assert.equal(engine.mode(), 'playing');
    publishUiSnapshot({ ...createUiSnapshot(), interaction: { kind: 'dialogue' } });
    assert.equal(engine.mode(), 'dialogue');
    engine.dispose();
});
