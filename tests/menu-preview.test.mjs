import assert from 'node:assert/strict';
import test from 'node:test';
import { computed, Injector, runInInjectionContext, signal } from '@angular/core';
import { Animation } from '@babylonjs/core/Animations/animation.js';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import '@babylonjs/core/Animations/animatable.js';
import { Bone } from '@babylonjs/core/Bones/bone.js';
import { Skeleton } from '@babylonjs/core/Bones/skeleton.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { Scene } from '@babylonjs/core/scene.js';
import { createDuckModel, createRifleModel } from './duck-model.mjs';
import { loadTypeScript } from './load-typescript.mjs';

function createRifleContainer(scene) {
    const container = new AssetContainer(scene);
    const rifle = createRifleModel(scene);
    container.rootNodes.push(rifle);
    container.meshes.push(rifle);
    container.removeAllFromScene();
    return { container, rifle };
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

test('preview switches from Idle to Running in the same scene and fits narrow canvases', async () => {
    const engine = new NullEngine({ renderWidth: 600, renderHeight: 400 });
    const scene = new Scene(engine);
    try {
        const container = new AssetContainer(scene);
        const root = new TransformNode('duck-root', scene);
        const mesh = createDuckModel(scene, { width: 1, height: 2, depth: 0.75 });
        mesh.parent = root;
        container.rootNodes.push(root);
        container.transformNodes.push(root);
        container.meshes.push(mesh);
        for (const name of ['Idle', 'Running']) {
            const animation = new Animation(name, name === 'Running' ? 'position.y' : 'rotation.y', 30, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CYCLE);
            animation.setKeys([{ frame: 0, value: 0 }, { frame: 30, value: name === 'Running' ? 2 : 0.1 }]);
            const group = new AnimationGroup(name, scene);
            group.addTargetedAnimation(animation, root);
            container.animationGroups.push(group);
        }
        container.removeAllFromScene();
        const { container: rifleContainer, rifle } = createRifleContainer(scene);
        const containers = { './3d/player.glb': container, './3d/weapons/rifle.glb': rifleContainer };
        const { MenuView } = loadTypeScript('../src/game/rendering/menu/menu-view.ts', {
            '@babylonjs/core/Loading/sceneLoader.js': {
                LoadAssetContainerAsync: async (path, targetScene) => {
                    assert.ok(containers[path], path);
                    assert.equal(targetScene, scene);
                    return containers[path];
                },
            },
        });
        const view = new MenuView(scene);
        await view.load(new AbortController().signal);
        assert.equal(mesh.parent, root);
        assert.equal(root.parent.name, 'menu-player');
        assert.equal(rifle.parent.name, 'mixamorig:RightHand');
        assert.equal(scene.meshes.includes(rifle), true);
        assert.equal(container.animationGroups[0].isStarted, true);
        const initialTarget = scene.activeCamera.target.clone();
        const initialRadius = scene.activeCamera.radius;
        assert.ok(initialTarget.y > 0.5, 'Camera must include the higher Running pose before switching');
        view.setAnimation('Running');
        assert.equal(Boolean(container.animationGroups[0].isStarted), false);
        assert.equal(container.animationGroups[1].isStarted, true);
        assert.equal(container.animationGroups[1].loopAnimation, true);
        assert.equal(container.animationGroups[1].isAdditive, false);
        assert.ok(scene.activeCamera.target.equals(initialTarget));
        assert.equal(scene.activeCamera.radius, initialRadius);
        for (const animation of container.animationGroups) {
            assert.equal(animation.enableBlending, true);
            assert.equal(animation.blendingSpeed, 0.06);
        }
        assert.equal(root.parent.name, 'menu-player');
        assert.equal(scene.meshes.includes(mesh), true);
        assert.equal(scene.clearColor.a, 0);
        engine.getAspectRatio = () => 0.5;
        view.resize();
        assert.ok(scene.activeCamera.radius > initialRadius);
        view.dispose();
        view.dispose();
        assert.equal(mesh.isDisposed(), true);
        assert.equal(rifle.isDisposed(), true);
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

test('menu framing keeps the skinned head inside the canvas throughout Idle and after resizing', async () => {
    const engine = new NullEngine({ renderWidth: 600, renderHeight: 800 });
    const scene = new Scene(engine);
    try {
        scene.useRightHandedSystem = true;
        const container = new AssetContainer(scene);
        const mesh = MeshBuilder.CreateBox('animated-duck', { width: 1, height: 2, depth: 0.75 }, scene);
        const skeleton = new Skeleton('duck-rig', 'duck-rig', scene);
        const bone = new Bone('duck-bone', skeleton, null, Matrix.Identity());
        // The bones that the menu turns toward the pointer, and the hand that holds the rifle.
        const nodes = {};
        for (const name of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'RightHand']) {
            const joint = new Bone(`mixamorig:${name}`, skeleton, bone, Matrix.Identity());
            nodes[name] = new TransformNode(`mixamorig:${name}`, scene);
            nodes[name].rotationQuaternion = Quaternion.Identity();
            joint.linkTransformNode(nodes[name]);
        }
        mesh.skeleton = skeleton;
        const vertexCount = mesh.getTotalVertices();
        const weights = new Float32Array(vertexCount * 4);
        for (let vertex = 0; vertex < vertexCount; vertex++) {
            weights[vertex * 4] = 1;
        }
        mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, new Float32Array(vertexCount * 4));
        mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, weights);
        const animation = new Animation('head-motion', 'position', 30, Animation.ANIMATIONTYPE_VECTOR3, Animation.ANIMATIONLOOPMODE_CYCLE);
        animation.setKeys([
            { frame: 0, value: new Vector3(0, 2, 0) },
            { frame: 15, value: new Vector3(0, 3, 0) },
            { frame: 30, value: new Vector3(0, 2, 0) },
        ]);
        const idle = new AnimationGroup('Idle', scene);
        idle.addTargetedAnimation(animation, bone);
        container.rootNodes.push(mesh);
        container.meshes.push(mesh);
        container.skeletons.push(skeleton);
        container.animationGroups.push(idle);
        container.removeAllFromScene();
        const { MenuView } = loadTypeScript('../src/game/rendering/menu/menu-view.ts', {
            '@babylonjs/core/Loading/sceneLoader.js': {
                LoadAssetContainerAsync: async path => path.endsWith('player.glb') ? container : createRifleContainer(scene).container,
            },
        });
        const view = new MenuView(scene);
        await view.load(new AbortController().signal);
        assert.ok(scene.activeCamera.target.y > 2, 'Camera must target the animated model, not the unposed origin');
        for (const aspectRatio of [1.5, 0.5]) {
            engine.getAspectRatio = () => aspectRatio;
            view.resize();
            for (const frame of [0, 7.5, 15, 22.5, 30]) {
                idle.goToFrame(frame);
                skeleton.prepare(true);
                mesh.refreshBoundingInfo({ applySkeleton: true });
                mesh.computeWorldMatrix(true);
                const transform = scene.activeCamera.getViewMatrix().multiply(scene.activeCamera.getProjectionMatrix(true));
                for (const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld) {
                    const projected = Vector3.TransformCoordinates(corner, transform);
                    assert.ok(Math.abs(projected.x) < 0.95, `Horizontal clipping at frame ${frame}: ${projected.x}`);
                    assert.ok(Math.abs(projected.y) < 0.95, `Head or feet clipped at frame ${frame}: ${projected.y}`);
                }
            }
        }

        // The head turns toward the pointer, on top of the animation, and the torso follows a little.
        engine.getDeltaTime = () => 16;
        view.lookAt(1, 0);
        for (let frame = 0; frame < 120; frame++) {
            scene.render();
        }
        const getTurn = name => 2 * Math.acos(Math.min(1, Math.abs(nodes[name].rotationQuaternion.w)));
        assert.ok(getTurn('Head') > 0.2, `The head only turned by ${getTurn('Head')}`);
        assert.ok(getTurn('Spine') > 0.01 && getTurn('Spine') < getTurn('Head'));
        view.dispose();
        assert.equal(getTurn('Head'), 0, 'The animated pose is given back');
        assert.equal(scene.onAfterAnimationsObservable.hasObservers(), false);
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

test('leaving the menu while the model loads discards the late asset container', async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        const pending = deferred();
        let disposals = 0;
        let presentations = 0;
        const { MenuView } = loadTypeScript('../src/game/rendering/menu/menu-view.ts', {
            '@babylonjs/core/Loading/sceneLoader.js': { LoadAssetContainerAsync: () => pending.promise },
        });
        const view = new MenuView(scene);
        const controller = new AbortController();
        const loading = view.load(controller.signal);
        const cancelled = assert.rejects(loading, { name: 'AbortError' });
        controller.abort();
        view.dispose();
        pending.resolve({
            dispose: () => disposals++,
            addAllToScene: () => presentations++,
        });
        await cancelled;
        assert.equal(disposals, 2, 'The player and its rifle');
        assert.equal(presentations, 0);
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

function createMenuRuntime(load = () => Promise.resolve()) {
    const calls = { engineDisposals: 0, sceneDisposals: 0, viewDisposals: 0, starts: 0, stops: 0, resizes: 0, viewResizes: 0, disconnects: 0, renders: 0, animations: [], looks: [] };
    const listeners = [];
    let observedCanvas;
    let render;
    let resize;
    let signal;
    const { MenuRuntime } = loadTypeScript('../src/game/runtime/menu-runtime.ts', {
        '@babylonjs/core/Engines/engine.js': { Engine: class {
            resize() {
                calls.resizes++;
            }
            runRenderLoop(callback) {
                calls.starts++;
                render = callback;
            }
            stopRenderLoop() {
                calls.stops++;
            }
            dispose() {
                calls.engineDisposals++;
            }
        } },
        '@babylonjs/core/scene.js': { Scene: class {
            render() {
                calls.renders++;
            }
            dispose() {
                calls.sceneDisposals++;
            }
        } },
        '../rendering/menu/menu-view': { MenuView: class {
            load(lifetimeSignal) {
                signal = lifetimeSignal;
                return load();
            }
            setAnimation(animation) {
                calls.animations.push(animation);
            }
            lookAt(x, y) {
                calls.looks.push([x, y]);
            }
            resize() {
                calls.viewResizes++;
            }
            dispose() {
                calls.viewDisposals++;
            }
        } },
        '../rendering/scene/babylon-configuration': { configureBabylon() {} },
    }, {
        window: { addEventListener: (type, listener, { signal }) => listeners.push({ type, listener, signal }) },
        document: { documentElement: { addEventListener: (type, listener, { signal }) => listeners.push({ type, listener, signal }) } },
        ResizeObserver: class {
            constructor(callback) {
                resize = callback;
            }
            observe(canvas) {
                observedCanvas = canvas;
            }
            disconnect() {
                calls.disconnects++;
            }
        },
    });
    const canvas = { getBoundingClientRect: () => ({ left: 100, top: 50, width: 300, height: 400 }) };
    const runtime = new MenuRuntime(canvas);
    /** Like the browser, which removes the listeners of an aborted signal. */
    const dispatch = (type, event = {}) => listeners.filter(entry => entry.type === type && !entry.signal.aborted).forEach(({ listener }) => listener(event));
    return { runtime, calls, canvas, dispatch, get observedCanvas() {
        return observedCanvas;
    }, get signal() {
        return signal;
    }, render: () => render(), resize: () => resize() };
}

test('menu runtime renders and resizes its preview, then releases every resource once', async () => {
    const menu = createMenuRuntime();
    await menu.runtime.start();
    menu.runtime.setAnimation('Running');
    assert.equal(menu.observedCanvas, menu.canvas);
    assert.equal(menu.calls.starts, 1);
    assert.deepEqual(menu.calls.animations, ['Running']);
    menu.render();
    menu.resize();
    assert.equal(menu.calls.renders, 1);
    assert.equal(menu.calls.resizes, 2);
    assert.equal(menu.calls.viewResizes, 2);
    menu.runtime.dispose();
    menu.runtime.dispose();
    menu.render();
    menu.resize();
    assert.equal(menu.calls.renders, 1);
    assert.equal(menu.calls.resizes, 2);
    assert.equal(menu.signal.aborted, true);
    for (const key of ['engineDisposals', 'sceneDisposals', 'viewDisposals', 'disconnects', 'stops']) {
        assert.equal(menu.calls[key], 1);
    }
});

test('the menu model looks at the pointer anywhere in the window, and straight ahead once it has left', async () => {
    const menu = createMenuRuntime();
    await menu.runtime.start();
    // The canvas is centered on (250, 250) and 400 high.
    menu.dispatch('pointermove', { clientX: 650, clientY: 50 });
    menu.dispatch('pointerleave');
    assert.deepEqual(menu.calls.looks, [[1, 0.5], [0, 0]]);
    menu.runtime.dispose();
    menu.dispatch('pointermove', { clientX: 0, clientY: 0 });
    assert.equal(menu.calls.looks.length, 2, 'A stopped preview no longer listens');
});

test('menu runtime never starts a render loop after cancellation during model loading', async () => {
    const pending = deferred();
    const menu = createMenuRuntime(() => pending.promise);
    const startup = menu.runtime.start();
    const cancelled = assert.rejects(startup, { name: 'AbortError' });
    menu.runtime.dispose();
    pending.resolve();
    await cancelled;
    assert.equal(menu.calls.starts, 0);
    assert.equal(menu.calls.engineDisposals, 1);
    assert.equal(menu.calls.sceneDisposals, 1);
});

test('animation changes during asset loading are applied without restarting the preview', async () => {
    const pending = deferred();
    const menu = createMenuRuntime(() => pending.promise);
    const startup = menu.runtime.start();
    menu.runtime.setAnimation('Running');
    pending.resolve();
    await startup;
    assert.deepEqual(menu.calls.animations, ['Running', 'Running']);
    assert.equal(menu.calls.starts, 1);
    menu.runtime.dispose();
});

test('menu runtime cleans up a failed preview load', async () => {
    const menu = createMenuRuntime(() => Promise.reject(new Error('Model unavailable')));
    await assert.rejects(menu.runtime.start(), /Model unavailable/);
    assert.equal(menu.calls.starts, 0);
    assert.equal(menu.calls.viewDisposals, 1);
    assert.equal(menu.calls.sceneDisposals, 1);
    assert.equal(menu.calls.engineDisposals, 1);
});

test('Angular keeps the same preview while changing animation and starting the game', async t => {
    const calls = [];
    const previews = [];
    const { GameRuntimeService } = loadTypeScript('../src/app/core/game-runtime/game-runtime.service.ts', {
        '@angular/core': { Service: () => target => target, computed, signal },
        '../../../game/runtime/game-runtime': { GameRuntime: {
            start: async () => calls.push('game'),
            dispose() {},
        } },
        '../../../game/runtime/menu-runtime': { MenuRuntime: class {
            constructor() {
                previews.push(this);
            }
            async start() {
                calls.push('preview');
            }
            setAnimation(animation) {
                calls.push(animation);
            }
            dispose() {
                calls.push('preview-disposed');
            }
        } },
        '../../../game/runtime/game-seed': { GameSeed: class {} },
    });
    const injector = Injector.create({ providers: [] });
    t.after(() => injector.destroy());
    const runtime = runInInjectionContext(injector, () => new GameRuntimeService());
    const canvas = {};
    await runtime.startMenuPreview(canvas);
    assert.deepEqual(calls, ['preview']);
    runtime.setMenuPreviewAnimation(canvas, 'Running');
    await runtime.start({});
    assert.equal(previews.length, 1);
    assert.deepEqual(calls, ['preview', 'Running', 'game']);
    runtime.stopMenuPreview(canvas);
    assert.deepEqual(calls, ['preview', 'Running', 'game', 'preview-disposed']);
    runtime.dispose();
});

test('a late failure from an old menu preview cannot stop its replacement', async t => {
    const pending = deferred();
    const previews = [];
    const { GameRuntimeService } = loadTypeScript('../src/app/core/game-runtime/game-runtime.service.ts', {
        '@angular/core': { Service: () => target => target, computed, signal },
        '../../../game/runtime/game-runtime': { GameRuntime: {} },
        '../../../game/runtime/menu-runtime': { MenuRuntime: class {
            constructor() {
                previews.push(this);
            }
            start() {
                return previews.length === 1 ? pending.promise : Promise.resolve();
            }
            dispose() {
                this.isDisposed = true;
            }
        } },
        '../../../game/runtime/game-seed': { GameSeed: class {} },
    });
    const injector = Injector.create({ providers: [] });
    t.after(() => injector.destroy());
    const runtime = runInInjectionContext(injector, () => new GameRuntimeService());
    const canvas = {};
    const oldStartup = runtime.startMenuPreview(canvas);
    const failed = assert.rejects(oldStartup, /Old request failed/);
    await runtime.startMenuPreview(canvas);
    pending.reject(new Error('Old request failed'));
    await failed;
    assert.equal(previews[0].isDisposed, true);
    assert.equal(previews[1].isDisposed, undefined);
    runtime.stopMenuPreview();
    assert.equal(previews[1].isDisposed, true);
});
