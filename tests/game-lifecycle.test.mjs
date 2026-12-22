import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import test from 'node:test';
import { firstValueFrom } from 'rxjs';
import { computed, Injector, runInInjectionContext, signal } from '@angular/core';
import { GameLifetime } from '../src/game/runtime/game-lifetime.ts';
import { loadTypeScript } from './load-typescript.mjs';

test('disposal cancels deferred work and delayed loading notifications', async () => {
    const session = new GameLifetime();
    let callbackCount = 0;
    let loadingCount = 0;
    const loading = session.loaded$.subscribe(() => loadingCount++);
    session.schedule(() => callbackCount++, 10);
    session.finishLoading();
    session.dispose();
    session.dispose();
    session.schedule(() => callbackCount++, 0);
    await wait(30);
    assert.equal(session.signal.aborted, true);
    assert.equal(session.isReady, false);
    assert.equal(loading.closed, true);
    assert.equal(callbackCount, 0);
    assert.equal(loadingCount, 0);
});

test('a new session receives its own loading notification after the previous one completed', async () => {
    const first = new GameLifetime();
    const firstLoaded = firstValueFrom(first.loaded$);
    first.finishLoading();
    await firstLoaded;
    first.dispose();
    const second = new GameLifetime();
    const secondLoaded = firstValueFrom(second.loaded$);
    second.finishLoading();
    await secondLoaded;
    assert.equal(second.isReady, true);
    second.dispose();
});

test('pausing preserves deferred work delays, including work scheduled while paused', t => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
    const lifetime = new GameLifetime();
    t.after(() => lifetime.dispose());
    const calls = [];
    lifetime.schedule(() => calls.push('before-pause'), 100);
    t.mock.timers.tick(25);
    lifetime.setPaused(true);
    lifetime.setPaused(true);
    lifetime.schedule(() => calls.push('during-pause'), 50);
    t.mock.timers.tick(60000);
    assert.deepEqual(calls, []);
    lifetime.setPaused(false);
    lifetime.setPaused(false);
    t.mock.timers.tick(49);
    assert.deepEqual(calls, []);
    t.mock.timers.tick(1);
    assert.deepEqual(calls, ['during-pause']);
    t.mock.timers.tick(25);
    assert.deepEqual(calls, ['during-pause', 'before-pause']);
    lifetime.schedule(() => calls.push('disposed'), 100);
    lifetime.setPaused(true);
    lifetime.dispose();
    lifetime.setPaused(false);
    t.mock.timers.tick(1000);
    assert.deepEqual(calls, ['during-pause', 'before-pause']);
});

const { createPlayerProfile } = loadTypeScript('../src/game/gameplay/progression/player-profile.ts');
const startOptions = { profile: createPlayerProfile() };

function createRuntime(loadAssets) {
    const observables = loadTypeScript('../src/game/runtime/game-observables.ts');
    const engines = [];
    const scenes = [];
    const playerViews = [];
    const worldViews = [];
    const cleanups = new Map();
    const counts = { players: 0, inputs: 0, renders: 0, updates: [], inputChecks: 0, pauseChanges: [], suspensions: [], commands: [], animationResets: 0, loadings: 0 };
    const players = [];
    let elapsedTime = 0;
    const manager = name => ({
        getInstance: () => ({
            createLightning() {},
            createPlayer() {
                counts.players++;
            },
            generateWorld() {},
        }),
        dispose: () => cleanups.set(name, (cleanups.get(name) ?? 0) + 1),
    });
    class Engine {
        frameId = 0;
        constructor(canvas) {
 this.canvas = canvas;
 engines.push(this); 
}
        stopRenderLoop() {
            this.isRunning = false;
        }
        runRenderLoop(render) {
 this.render = render;
 this.isRunning = true; 
}
        getFps() {
            return 60;
        }
        getDeltaTime() {
            return 16;
        }
        dispose() {
            this.isDisposed = true;
        }
    }
    class Scene {
        meshes = [{}, {}, {}];
        onNewMeshAddedObservable = { add() {} };
        constructor() {
            scenes.push(this);
        }
        dispose() {
            this.isDisposed = true;
        }
        render() {
            counts.renders++;
            elapsedTime += 3;
        }
        resetLastAnimationTimeFrame() {
            counts.animationResets++;
        }
        getTotalVertices() {
            return 30;
        }
    }
    const { GameRuntime } = loadTypeScript('../src/game/runtime/game-runtime.ts', {
        '@babylonjs/core/Engines/engine.js': { Engine },
        '@babylonjs/core/scene.js': { Scene, ScenePerformancePriority: { Intermediate: 1 } },
        '../gameplay/game': { Game: class {
            player = { health: 100, maxHealth: 100 };
            constructor(view, profile) {
                this.profile = profile;
                counts.players++;
                players.push(this.player);
            }
            update(commands, deltaTime) {
                counts.updates.push(deltaTime);
                elapsedTime += 2;
            }
            send(command) {
                counts.commands.push(command);
                if (command.type === 'takeItem') {
                    this.player.interaction = null;
                }
                if (command.type === 'abandonRun') {
                    this.profile = { ...this.profile, day: this.profile.day + 1 };
                }
            }
            getUiSnapshot() {
                const { health, maxHealth } = this.player;
                return {
                    hud: { health, maxHealth, shield: 0, rollCharge: 1, crystals: this.profile.crystals, items: [], boss: null, prompt: null },
                    runState: { status: health === 0 ? 'dead' : 'playing' },
                    interaction: this.player.interaction ?? null,
                    profile: this.profile,
                };
            }
            onLoaded() {
                counts.loadings++;
            }
            takeEvents() {
                return [];
            }
            dispose() {
                cleanups.set('game', (cleanups.get('game') ?? 0) + 1);
            }
        } },
        '../rendering/game-presentation': { GamePresentation: class {
            playerView = {};
            constructor() {
                playerViews.push(this.playerView);
            }
            dispose() {}
        } },
        '../input/player-inputs': { PlayerInputs: { ...manager('inputs'), setPaused(isPaused) {
            counts.pauseChanges.push(isPaused);
        }, setSuspended(isSuspended) {
            counts.suspensions.push(isSuspended);
        }, checkInputs() {
            counts.inputChecks++;
        }, getCommands() {
            return {};
        }, init() {
            counts.inputs++;
        } } },
        '../rendering/assets/assets': { AssetManager: { ...manager('assets'), loadAssets } },
        '../rendering/lighting/lighting': { LightingManager: manager('lighting') },
        '../rendering/camera/world-view': { WorldView: class {
            worldX = 10;
            worldY = -6;
            constructor(player) {
                this.player = player;
                worldViews.push(this);
            }
            generateWorld() {}
            present() {}
        } },
        '../rendering/world/world-renderer': { WorldRenderer: manager('generator') },
        './debug': { DebugManager: class {
            constructor(player, worldView) {
                this.player = player;
                this.worldView = worldView;
            }
        } },
        '../rendering/scene/babylon-configuration': { configureBabylon() {} },
        './game-lifetime': { GameLifetime },
        './game-observables': observables,
        '../rendering/scene/performance': { Performance: { ...manager('performance'), setPerformance() {} } },
    }, { window: new EventTarget(), performance: { now: () => elapsedTime } });
    return { GameRuntime, engines, scenes, counts, cleanups, players, playerViews, worldViews, ...observables };
}

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

test('stopping during asset loading prevents player creation and render-loop startup', async () => {
    const assets = deferred();
    const runtime = createRuntime(() => assets.promise);
    const startup = runtime.GameRuntime.start({}, startOptions);
    const stopped = assert.rejects(startup, { name: 'AbortError' });
    runtime.GameRuntime.dispose();
    assets.resolve();
    await stopped;
    assert.equal(runtime.counts.players, 0);
    assert.equal(runtime.counts.inputs, 0);
    assert.equal(runtime.engines[0].isRunning, false);
    assert.equal(runtime.engines[0].isDisposed, true);
    assert.equal(runtime.scenes[0].isDisposed, true);
});

test('a late failure from an old startup cannot dispose the replacement session', async () => {
    const oldAssets = deferred();
    let loadCount = 0;
    const runtime = createRuntime(() => ++loadCount === 1 ? oldAssets.promise : Promise.resolve());
    const firstStartup = runtime.GameRuntime.start({}, startOptions);
    const firstFailed = assert.rejects(firstStartup, /old request failed/);
    await runtime.GameRuntime.start({}, startOptions);
    const debug = runtime.GameRuntime.debug;
    assert.equal(debug.player, runtime.playerViews[0]);
    assert.equal(debug.worldView, runtime.worldViews[0]);
    assert.equal(debug.worldView.player, debug.player);
    oldAssets.reject(new Error('old request failed'));
    await firstFailed;
    assert.equal(runtime.engines[0].isDisposed, true);
    assert.equal(runtime.engines[1].isDisposed, undefined);
    assert.equal(runtime.engines[1].isRunning, true);
    assert.equal(runtime.counts.players, 1);
    assert.equal(runtime.GameRuntime.debug, debug);
    runtime.GameRuntime.dispose();
    assert.throws(() => runtime.GameRuntime.debug, /not initialized/);
});

test('a failed startup releases the scene, engine and every manager', async () => {
    const runtime = createRuntime(() => Promise.reject(new Error('asset failed')));
    await assert.rejects(runtime.GameRuntime.start({}, startOptions), /asset failed/);
    assert.equal(runtime.engines[0].isDisposed, true);
    assert.equal(runtime.scenes[0].isDisposed, true);
    assert.equal(runtime.GameRuntime.isReady, false);
    for (const cleanupCount of runtime.cleanups.values()) {
        assert.equal(cleanupCount, 2);
    }
});

test('runtime publishes debug statistics every ten frames and ignores stopped render loops', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    const updates = [];
    const subscription = runtime.debugStats$.subscribe(stats => updates.push(stats));
    t.after(() => {
        subscription.unsubscribe();
        runtime.GameRuntime.dispose();
    });
    await runtime.GameRuntime.start({}, startOptions);
    assert.equal(updates.at(-1).fps, 0);
    updates.length = 0;
    const firstEngine = runtime.engines[0];
    firstEngine.frameId = 9;
    firstEngine.render();
    assert.equal(updates.length, 0);
    firstEngine.frameId = 10;
    firstEngine.render();
    assert.deepEqual({ ...updates[0] }, { fps: 60, frameTime: 5, worldX: 10, worldY: -6, meshCount: 3, polygonCount: 10 });
    assert.equal(runtime.counts.updates.at(-1), 16, 'Gameplay keeps the interval between frames as its delta time');
    await runtime.GameRuntime.start({}, startOptions);
    assert.equal(updates.at(-1).fps, 0);
    firstEngine.render();
    assert.equal(updates.length, 2);
    const secondEngine = runtime.engines[1];
    secondEngine.frameId = 10;
    secondEngine.render();
    assert.equal(updates.length, 3);
    runtime.GameRuntime.dispose();
    assert.equal(updates.at(-1).fps, 0);
    secondEngine.render();
    assert.equal(updates.length, 4);
});

test('runtime publishes initial health, damage, healing, death, and resets between sessions', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    const updates = [];
    const subscription = runtime.hud$.subscribe(({ health, maxHealth }) => updates.push({ current: health, max: maxHealth }));
    t.after(() => {
        subscription.unsubscribe();
        runtime.GameRuntime.dispose();
    });
    assert.deepEqual(updates.at(-1), { current: 0, max: 0 });
    await runtime.GameRuntime.start({}, startOptions);
    assert.deepEqual(updates.at(-1), { current: 100, max: 100 });
    const engine = runtime.engines[0];
    const player = runtime.players[0];
    const initialUpdateCount = updates.length;
    engine.render();
    assert.equal(updates.length, initialUpdateCount);
    player.health = 75;
    engine.render();
    assert.deepEqual(updates.at(-1), { current: 75, max: 100 });
    player.health = 90;
    engine.render();
    assert.deepEqual(updates.at(-1), { current: 90, max: 100 });
    player.health = 0;
    engine.render();
    assert.deepEqual(updates.at(-1), { current: 0, max: 100 });
    await runtime.GameRuntime.start({}, startOptions);
    assert.deepEqual(updates.at(-2), { current: 0, max: 0 });
    assert.deepEqual(updates.at(-1), { current: 100, max: 100 });
    const restartUpdateCount = updates.length;
    engine.render();
    assert.equal(updates.length, restartUpdateCount);
    runtime.GameRuntime.dispose();
    assert.deepEqual(updates.at(-1), { current: 0, max: 0 });
});

test('an item panel pauses the session until the item is taken, whatever the pause of the user', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    t.after(() => runtime.GameRuntime.dispose());
    await runtime.GameRuntime.start({}, startOptions);
    runtime.GameRuntime.finishLoading();
    const [engine] = runtime.engines;
    runtime.players[0].interaction = { kind: 'item', items: [] };
    engine.render();
    const { renders } = runtime.counts;
    engine.render();
    assert.equal(runtime.counts.renders, renders);
    runtime.GameRuntime.setPaused(true);
    runtime.GameRuntime.setPaused(false);
    engine.render();
    assert.equal(runtime.counts.renders, renders, 'The end of the pause does not close the panel');
    runtime.GameRuntime.send({ type: 'takeItem', index: 0 });
    engine.render();
    assert.equal(runtime.counts.renders, renders + 1);
    assert.deepEqual(runtime.counts.pauseChanges, [true, false]);
});

test('a conversation takes the keys while the world keeps running, and the game learns when it is on screen', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    t.after(() => runtime.GameRuntime.dispose());
    await runtime.GameRuntime.start({}, startOptions);
    const [engine] = runtime.engines;
    engine.render();
    assert.equal(runtime.counts.loadings, 0);
    runtime.GameRuntime.finishLoading();
    await wait(600);
    assert.equal(runtime.counts.loadings, 1);
    runtime.players[0].interaction = { kind: 'dialogue' };
    engine.render();
    engine.render();
    assert.deepEqual(runtime.counts.suspensions, [true]);
    runtime.players[0].interaction = { kind: 'shop' };
    engine.render();
    assert.equal(runtime.counts.updates.length, 4);
    runtime.players[0].interaction = null;
    engine.render();
    assert.deepEqual(runtime.counts.suspensions, [true, false]);
});

test('pause freezes rendering, inputs, and gameplay, then resumes without restarting the session', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    t.after(() => runtime.GameRuntime.dispose());
    await runtime.GameRuntime.start({}, startOptions);
    const engine = runtime.engines[0];
    runtime.GameRuntime.setPaused(true);
    engine.render();
    assert.equal(runtime.counts.renders, 1, 'Loading cannot be paused');
    runtime.GameRuntime.finishLoading();
    runtime.GameRuntime.setPaused(true);
    runtime.GameRuntime.setPaused(true);
    engine.render();
    engine.render();
    assert.equal(runtime.counts.renders, 1);
    assert.deepEqual(runtime.counts.updates, [16]);
    assert.equal(runtime.counts.inputChecks, 1);
    assert.deepEqual(runtime.counts.pauseChanges, [true]);
    runtime.GameRuntime.setPaused(false);
    runtime.GameRuntime.setPaused(false);
    engine.render();
    assert.equal(runtime.counts.renders, 2);
    assert.deepEqual(runtime.counts.updates, [16, 16]);
    assert.equal(runtime.counts.inputChecks, 2);
    assert.equal(runtime.counts.animationResets, 1);
    assert.deepEqual(runtime.counts.pauseChanges, [true, false]);
    assert.equal(runtime.counts.players, 1);

    runtime.GameRuntime.setPaused(true);
    await runtime.GameRuntime.start({}, startOptions);
    runtime.engines[1].render();
    assert.equal(runtime.counts.renders, 3, 'A new session starts unpaused');
    engine.render();
    assert.equal(runtime.counts.renders, 3);
});

function createSessionService(runtime, t) {
    const destroyRef = {};
    const uiStoreToken = {};
    const saveToken = {};
    const errors = [];
    const saves = [];
    const destroyCallbacks = [];
    const { GameRuntimeService } = loadTypeScript('../src/app/core/game-runtime/game-runtime.service.ts', {
        '@angular/core': { Service: () => target => target, computed, signal },
        '../../../game/runtime/game-runtime': { GameRuntime: runtime.GameRuntime },
        '../../../game/runtime/game-observables': runtime,
        '../../../game/runtime/menu-runtime': { MenuRuntime: class {} },
        '../../../game/runtime/game-seed': { GameSeed: class {
            value = 'test';
        } },
    });
    const ui = {
        isLoading: true,
        initialize() {
 this.initializations = (this.initializations ?? 0) + 1;
 this.error = undefined; 
 this.isLoading = true;
},
        updateStats() {},
        hasLoadingOverlay() {
            return this.isLoading;
        },
        finishLoading() {
            this.isLoading = false;
        },
        failLoading(error) {
            this.error = error;
        },
    };
    const injector = Injector.create({ providers: [] });
    t.after(() => injector.destroy());
    const engine = runInInjectionContext(injector, () => new GameRuntimeService());
    const instances = new Map([
        [GameRuntimeService, engine],
        [destroyRef, { onDestroy: callback => destroyCallbacks.push(callback) }],
        [uiStoreToken, ui],
        [saveToken, { profile: () => saves.at(-1) ?? createPlayerProfile(), save: profile => saves.push(profile) }],
    ]);
    const { GameSessionService } = loadTypeScript('../src/app/features/gameplay/game-session.service.ts', {
        '@angular/core': {
            Service: () => target => target,
            inject: token => instances.get(token),
            DestroyRef: destroyRef,
        },
        '../../core/game-runtime/game-runtime.service': { GameRuntimeService },
        '../../core/save/save.service': { SaveService: saveToken },
        './game-ui.service': { GameUiService: uiStoreToken },
    }, { console: { error: error => errors.push(error) } });
    return { service: new GameSessionService(), engine, ui, errors, saves, destroyCallbacks };
}

test('the Angular service ignores old startup errors and disposes the current session on destruction', async t => {
    const oldAssets = deferred();
    let loadCount = 0;
    const runtime = createRuntime(() => ++loadCount === 1 ? oldAssets.promise : Promise.resolve());
    const { service, engine, ui, errors, destroyCallbacks } = createSessionService(runtime, t);
    const firstStartup = service.start({});
    await service.start({});
    oldAssets.reject(new Error('obsolete failure'));
    await firstStartup;
    assert.equal(ui.error, undefined);
    assert.equal(errors.length, 0);
    assert.equal(runtime.engines[1].isRunning, true);
    runtime.engines[1].frameId = 10;
    runtime.engines[1].render();
    assert.equal(engine.stats().fps, 60);
    destroyCallbacks.forEach(callback => callback());
    assert.equal(runtime.engines[1].isDisposed, true);
    runtime.engines[1].render();
    assert.equal(engine.stats().fps, 0);
});

test('the Angular service reports a current startup failure after releasing its resources', async t => {
    const error = new Error('current failure');
    const runtime = createRuntime(() => Promise.reject(error));
    const { service, engine, ui, errors } = createSessionService(runtime, t);
    await service.start({});
    assert.equal(ui.error, error);
    assert.deepEqual(errors, [error]);
    assert.equal(runtime.engines[0].isDisposed, true);
    assert.equal(engine.stats().fps, 0);
    service.dispose();
});

test('replay replaces the dead session on the same canvas and restores player health', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    const { service, engine, ui } = createSessionService(runtime, t);
    t.after(() => service.dispose());
    const canvas = {};
    await service.start(canvas);
    const firstEngine = runtime.engines[0];
    runtime.players[0].health = 0;
    firstEngine.render();
    assert.equal(engine.mode(), 'run-over');
    await service.replay();
    assert.equal(firstEngine.isDisposed, true);
    assert.equal(firstEngine.isRunning, false);
    assert.equal(runtime.engines[1].canvas, canvas);
    assert.equal(runtime.engines[1].isRunning, true);
    assert.equal(runtime.counts.players, 2);
    assert.equal(runtime.counts.inputs, 2);
    assert.equal(ui.initializations, 2);
    assert.equal(engine.mode(), 'playing');
    assert.deepEqual([engine.hud().health, engine.hud().maxHealth], [100, 100]);
    firstEngine.render();
    assert.equal(engine.mode(), 'playing');
    service.dispose();
    await service.replay();
    assert.equal(runtime.engines.length, 2);
    assert.equal(engine.mode(), 'playing');
});

test('the session toggles pause only during gameplay and clears pause on resume, replay, and disposal', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    const { service, engine, ui } = createSessionService(runtime, t);
    t.after(() => service.dispose());
    service.togglePause();
    assert.equal(engine.mode(), 'playing');
    await service.start({});
    service.togglePause();
    assert.equal(engine.mode(), 'playing');
    runtime.GameRuntime.finishLoading();
    service.togglePause();
    assert.equal(engine.mode(), 'playing', 'The loading overlay must be dismissed first');
    ui.finishLoading();
    service.togglePause();
    assert.equal(engine.mode(), 'paused');
    service.togglePause();
    assert.equal(engine.mode(), 'playing');
    service.togglePause();
    service.resume();
    assert.equal(engine.mode(), 'playing');
    service.togglePause();
    await service.replay();
    assert.equal(engine.mode(), 'playing');
    runtime.GameRuntime.finishLoading();
    ui.finishLoading();
    runtime.players[1].health = 0;
    runtime.engines[1].render();
    assert.equal(engine.mode(), 'run-over');
    service.togglePause();
    assert.equal(engine.mode(), 'run-over', 'Game Over cannot be dismissed with Escape');
    await service.replay();
    runtime.GameRuntime.finishLoading();
    ui.finishLoading();
    service.togglePause();
    assert.equal(engine.mode(), 'paused');
    service.dispose();
    assert.equal(engine.mode(), 'playing');
    service.togglePause();
    assert.equal(engine.mode(), 'playing');
    assert.equal(engine.mode.set, undefined);
});

test('interface commands reach the inputs or the game of the running session only', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    t.after(() => runtime.GameRuntime.dispose());
    runtime.GameRuntime.send({ type: 'debugReturnToVillage' });
    await runtime.GameRuntime.start({}, startOptions);
    runtime.GameRuntime.send({ type: 'setInputSuspended', isSuspended: true });
    runtime.engines[0].render();
    assert.deepEqual(runtime.counts.suspensions, [true]);
    assert.deepEqual(runtime.counts.updates, [16], 'The world keeps running');
    runtime.GameRuntime.send({ type: 'debugTeleport', x: 1, y: 2 });
    assert.deepEqual(runtime.counts.commands, [{ type: 'debugTeleport', x: 1, y: 2 }]);
});

test('an abandoned run is saved before the next one starts from it, even from the pause menu', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    const { service, engine, ui, saves } = createSessionService(runtime, t);
    t.after(() => service.dispose());
    await service.start({});
    runtime.GameRuntime.finishLoading();
    ui.finishLoading();
    service.togglePause();
    assert.equal(engine.mode(), 'paused');
    service.abandonRun();
    assert.equal(saves.at(-1).day, 2);
    await service.replay();
    assert.equal(engine.profile().day, 2);
    assert.equal(engine.mode(), 'playing');
});

test('the end of a run takes the keys while the world keeps running', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    t.after(() => runtime.GameRuntime.dispose());
    await runtime.GameRuntime.start({}, startOptions);
    runtime.players[0].health = 0;
    runtime.engines[0].render();
    runtime.engines[0].render();
    assert.deepEqual(runtime.counts.suspensions, [true]);
    assert.equal(runtime.counts.updates.length, 2);
});

test('the session starts from the saved profile and saves the profile published by the game', async t => {
    const runtime = createRuntime(() => Promise.resolve());
    const { service, engine, saves, destroyCallbacks } = createSessionService(runtime, t);
    const saved = { ...createPlayerProfile(), crystals: 12 };
    saves.push(saved);
    await service.start({});
    assert.equal(engine.hud().crystals, 12);
    assert.equal(saves.at(-1).crystals, 12);
    const saveCount = saves.length;
    runtime.engines[0].render();
    service.dispose();
    assert.equal(saves.length, saveCount, 'Neither an unchanged profile nor the end of a session is saved');
    destroyCallbacks.forEach(callback => callback());
    await engine.start({}, createPlayerProfile());
    assert.equal(saves.length, saveCount);
    engine.dispose();
});
