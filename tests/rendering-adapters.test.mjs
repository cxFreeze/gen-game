import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
import '@babylonjs/core/Collisions/collisionCoordinator.js';
import { BehaviorSubject, EMPTY, NEVER, of } from 'rxjs';
import '@babylonjs/core/Animations/animatable.js';
import { createDuckModel, createRifleModel } from './duck-model.mjs';
import { loadTypeScript } from './load-typescript.mjs';

const idlePresentation = {
    hasMoved: false, movementDirection: null, movementSpeed: 85, isRolling: false, rollDuration: 0.3, aimDirection: 0,
    isAiming: false, range: 250, isFiring: false, hasFired: false, hitProtection: 0, rifleAccessories: [],
};

function createPlayerView(scene, characterViewModule, animations, presentation) {
    const model = createDuckModel(scene);
    const rifle = createRifleModel(scene);
    const { PlayerView } = loadTypeScript('../src/game/rendering/characters/player-view.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
        '../assets/assets': { AssetManager: {
            getWorldAsset: () => ({ mesh: model, scale: 1, sizeY: 2, animations }),
            getWeaponAsset: () => ({ mesh: rifle }),
        } },
        '../lighting/lighting': { LightingManager: { getInstance: () => ({ shadowGenerator: { addShadowCaster() {} } }) } },
        './character-view': characterViewModule,
    });
    return new PlayerView({ x: 10, y: 0, z: 20 }, presentation);
}

test('player view keeps physical accessors live and releases its meshes without gameplay logic', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        const characterViewModule = loadTypeScript('../src/game/rendering/characters/character-view.ts', {
            '../../runtime/game-runtime': { GameRuntime: { scene } },
        });
        let disposals = 0;
        const view = createPlayerView(scene, characterViewModule, {}, { removeCharacter: () => disposals++ });
        const movement = [];
        view.playerMoved$.subscribe(value => movement.push(value));
        view.translate(1, 2);
        assert.equal(view.position.x, 11);
        assert.equal(view.position.z, 22);
        view.rotation = Math.PI;
        assert.equal(view.mesh.rotation.y, Math.PI);
        view.rotation = 0;
        view.present({ ...idlePresentation, hasMoved: true, movementDirection: 0, isFiring: true, isAiming: true });
        assert.deepEqual(movement, [false, true]);
        assert.equal(scene.getMeshByName('noproj-aimLine').isVisible, true);
        const meshCount = scene.meshes.length;
        const materialCount = scene.materials.length;
        view.showDamage(100, 75, 100);
        assert.equal(scene.meshes.length, meshCount, 'Player damage must not create a floating health bar');
        assert.equal(view.mesh.instancedBuffers.hitFlash.a, 0.8, 'Player damage must flash the player model');
        assert.equal(scene.materials.length, materialCount);
        assert.equal(view.fire, undefined);
        assert.equal(view.takeDamage, undefined);
        view.dispose();
        view.dispose();
        assert.equal(view.mesh.isDisposed(), true);
        assert.equal(scene.getMeshByName('noproj-aimLine'), null);
        assert.equal(disposals, 1);
        assert.equal(scene.getMeshByName('player-rifle'), null, 'The rifle is not a child of the player mesh');
        assert.equal(scene.getMeshByName('noproj-muzzle-flash'), null);
        assert.equal(scene.onAfterAnimationsObservable.hasObservers(), false);
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

test('the player shoots from the end of the rifle, aimed by the torso, and the rifle hides with the player', () => {
    const engine = new NullEngine();
    engine.getDeltaTime = () => 16;
    const scene = new Scene(engine);
    try {
        scene.useRightHandedSystem = true;
        new UniversalCamera('camera', new Vector3(0, 50, -50), scene);
        const characterViewModule = loadTypeScript('../src/game/rendering/characters/character-view.ts', {
            '../../runtime/game-runtime': { GameRuntime: { scene } },
        });
        const view = createPlayerView(scene, characterViewModule, {}, { removeCharacter() {} });
        const rifle = scene.getMeshByName('player-rifle');
        const direction = Math.PI / 3;
        const state = { ...idlePresentation, aimDirection: direction, isFiring: true, isAiming: true };
        const origin = view.getShotOrigin(direction);
        view.present({ ...state, hasFired: true });
        for (let frame = 0; frame < 60; frame++) {
            scene.render();
            view.present(state);
        }
        const muzzle = Vector3.TransformCoordinates(new Vector3(0, 0.078, 0.965), rifle.computeWorldMatrix(true));
        assert.ok(Vector3.Distance(muzzle, new Vector3(origin.x, origin.y, origin.z)) < 0.1, 'The shot leaves from the muzzle of the aimed rifle');

        view.present({ ...idlePresentation, hitProtection: 80 });
        scene.render();
        assert.equal(rifle.isVisible, false, 'The rifle blinks with the player');
        view.present(idlePresentation);
        scene.render();
        assert.equal(rifle.isVisible, true);
        view.dispose();
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

test('the rifle stays on the aim while the body turns round, up to the limit of the torso', () => {
    const engine = new NullEngine();
    engine.getDeltaTime = () => 16;
    const scene = new Scene(engine);
    try {
        scene.useRightHandedSystem = true;
        new UniversalCamera('camera', new Vector3(0, 50, -50), scene);
        const characterViewModule = loadTypeScript('../src/game/rendering/characters/character-view.ts', {
            '../../runtime/game-runtime': { GameRuntime: { scene } },
        });
        const view = createPlayerView(scene, characterViewModule, {}, { removeCharacter() {} });
        const rifle = scene.getMeshByName('player-rifle');
        const degrees = Math.PI / 180;
        const state = { ...idlePresentation, movementDirection: 0, aimDirection: 110 * degrees, isFiring: true, isAiming: true };
        const getMuzzle = () => Vector3.TransformCoordinates(new Vector3(0, 0.078, 0.965), rifle.computeWorldMatrix(true));
        for (let frame = 0; frame < 60; frame++) {
            view.present(state);
            scene.render();
        }
        const aimed = getMuzzle();
        for (let angle = 0; angle <= 180; angle += 9) {
            view.rotation = angle * degrees;
            view.present(state);
            const shot = view.getShotOrigin(state.aimDirection);
            assert.ok(Vector3.Distance(new Vector3(shot.x, shot.y, shot.z), aimed) < 0.01, `The aim line and the shots start at the muzzle, body at ${angle}°`);
            scene.render();
            assert.ok(Vector3.Distance(getMuzzle(), aimed) < 0.01, `The rifle does not move, body at ${angle}°`);
        }
        view.dispose();
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

test('the camera follows a player moved without any key once the intro is over', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        const { WorldView } = loadTypeScript('../src/game/rendering/camera/world-view.ts', {
            '../../runtime/game-runtime': {
                GameRuntime: { scene, engine, hideLoadingScreen$: of(undefined), disposed$: NEVER },
            },
            '../lighting/lighting': { LightingManager: { getInstance: () => ({ setSunPosition() {} }) } },
        });
        const player = MeshBuilder.CreateBox('player', {}, scene);
        const playerMoved$ = new BehaviorSubject(false);
        const view = new WorldView({ position: player.position, mesh: player, playerMoved$ });
        view.generateWorld();
        const introHeight = scene.activeCamera.position.y;
        view.present({ playerPosition: player.position, impacts: [] });
        assert.equal(scene.activeCamera.position.y, introHeight, 'The intro is not interrupted by a still player');
        player.position.set(300, 0, 100);
        playerMoved$.next(true);
        view.present({ playerPosition: player.position, impacts: [] });
        assert.equal(scene.activeCamera.position.x, 300);

        engine.getDeltaTime = () => 16;
        const rest = scene.activeCamera.position.clone();
        let farthest = 0;
        for (let frame = 0; frame < 60; frame++) {
            view.present({ playerPosition: player.position, impacts: ['slam', 'charge', 'player-hit', 'explosion', 'slam'] });
            farthest = Math.max(farthest, Vector3.Distance(scene.activeCamera.position, rest));
        }
        assert.ok(farthest > 0.5 && farthest < 6, `Impacts shake the camera without adding up: ${farthest}`);
        for (let frame = 0; frame < 17; frame++) {
            view.present({ playerPosition: player.position, impacts: [] });
        }
        assert.deepEqual(scene.activeCamera.position.asArray(), rest.asArray(), 'Nothing of a shake lasts');
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

test('camera FXAA stays on the game engine when a newer menu preview is disposed', t => {
    const gameEngine = new NullEngine();
    const gameScene = new Scene(gameEngine);
    const previewEngine = new NullEngine();
    new Scene(previewEngine);
    t.after(() => {
        previewEngine.dispose();
        gameEngine.dispose();
    });
    const { WorldView } = loadTypeScript('../src/game/rendering/camera/world-view.ts', {
        '../../runtime/game-runtime': {
            GameRuntime: { scene: gameScene, engine: gameEngine, hideLoadingScreen$: EMPTY, disposed$: NEVER },
        },
        '../lighting/lighting': { LightingManager: { getInstance: () => ({ setSunPosition() {} }) } },
    });
    const player = MeshBuilder.CreateBox('player', {}, gameScene);
    const view = new WorldView({ position: Vector3.Zero(), mesh: player });
    view.generateWorld();

    const fxaa = gameScene.postProcesses.find(postProcess => postProcess.name === 'fxaa');
    assert.ok(fxaa);
    assert.equal(fxaa.getEngine() === gameEngine, true);
    assert.equal(fxaa._effectWrapper.options.engine === gameEngine, true, 'FXAA shaders must use the same engine as the game camera');

    previewEngine.dispose();
    assert.equal(fxaa._effectWrapper.options.engine.isDisposed, false);
    assert.equal(gameScene.activeCamera._postProcesses.includes(fxaa), true);
});

function createDeathView(t, meshFactory) {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.getAnimationRatio = () => 1;
    t.after(() => {
        scene.dispose();
        engine.dispose();
    });
    const characterViewModule = loadTypeScript('../src/game/rendering/characters/character-view.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
    });
    const mesh = meshFactory(scene);
    let removals = 0;
    const view = new characterViewModule.CharacterView(mesh, { removeCharacter: () => removals++ });
    return { scene, mesh, view, characterViewModule, getRemovals: () => removals };
}

// NullEngine does not draw: advance Babylon's particle simulation and signal a draw explicitly.
function renderDeathFrame(scene, particles) {
    particles.animate(true);
    if (particles.getActiveCount() > 0) {
        particles.onBeforeDrawParticlesObservable.notifyObservers(null);
    }
    scene.onAfterRenderObservable.notifyObservers(scene);
}

test('death cloud follows scaled, rotated model bounds and covers the model before hiding it', t => {
    const { scene, mesh, view, getRemovals } = createDeathView(t, scene => {
        const source = MeshBuilder.CreateBox('enemy-model', { width: 2, height: 6, depth: 3 }, scene);
        source.isVisible = false;
        const mesh = source.createInstance('char-enemy');
        mesh.position.set(30, 12, -40);
        mesh.scaling.set(2, 3, 4);
        mesh.rotation.y = Math.PI / 3;
        const accessory = MeshBuilder.CreateBox('accessory', { size: 2 }, scene);
        accessory.parent = mesh;
        accessory.position.y = 4;
        return mesh;
    });
    mesh.computeWorldMatrix(true);
    const bounds = mesh.getHierarchyBoundingVectors();
    view.showDeath();
    view.showDeath();
    const [particles] = scene.particleSystems;
    assert.equal(scene.particleSystems.length, 1);
    assert.equal(mesh.isEnabled(), true);
    assert.equal(mesh.isDisposed(), false);
    assert.equal(mesh.checkCollisions, false);
    assert.equal(mesh.isPickable, false);
    assert.equal(mesh.getChildMeshes()[0].checkCollisions, false);
    assert.equal(mesh.getChildMeshes()[0].isPickable, false);
    assert.equal(getRemovals(), 0);
    const size = bounds.max.subtract(bounds.min);
    const center = bounds.min.add(bounds.max).scale(0.5);
    assert.ok(particles.emitter.equalsWithEpsilon(center));
    for (const axis of ['x', 'y', 'z']) {
        const minimumCloudSize = particles.maxEmitBox[axis] - particles.minEmitBox[axis] + particles.minSize;
        const cloudSize = particles.maxEmitBox[axis] - particles.minEmitBox[axis] + particles.maxSize;
        assert.ok(minimumCloudSize > size[axis], `Even the smallest particles must extend beyond model size on ${axis}`);
        assert.ok(cloudSize <= size[axis] * 2.1 + 1e-8, `Cloud must stay proportional to model size on ${axis}`);
    }

    // Shader compilation or a missing draw must not hide the model.
    for (let frame = 0; frame < 12; frame++) {
        scene.onAfterRenderObservable.notifyObservers(scene);
    }
    assert.equal(mesh.isEnabled(), true);
    for (let frame = 0; frame < 7; frame++) {
        renderDeathFrame(scene, particles);
        assert.equal(mesh.isEnabled(), true);
        if (frame === 0) {
            assert.ok(particles.particles.every(particle => particle.color.a === 0), 'Cloud must start transparent');
        }
        if (frame === 2) {
            assert.ok(particles.particles.every(particle => particle.color.a > 0 && particle.color.a < 1), 'Cloud must fade in while the model remains visible');
        }
    }
    assert.equal(particles.getActiveCount(), particles.getCapacity());
    assert.ok(particles.particles.every(particle => particle.size >= particles.minSize && particle.size <= particles.maxSize));
    renderDeathFrame(scene, particles);
    assert.equal(mesh.isEnabled(), false);
    assert.equal(mesh.isDisposed(), false);
    assert.ok(particles.particles.every(particle => particle.color.a === 1), 'Cloud must remain opaque while hiding the model');

    const coveringPositions = particles.particles.map(particle => particle.position.clone());
    for (let frame = 0; frame < 18; frame++) {
        renderDeathFrame(scene, particles);
    }
    assert.ok(particles.particles.every(particle => particle.color.a > 0 && particle.color.a < 0.25), 'Smoke must be mostly faded shortly after the model disappears');
    assert.ok(particles.particles.some(particle => particle.size > particles.maxSize));
    const modelSize = Math.max(size.x, size.y, size.z);
    assert.ok(particles.particles.some((particle, index) => {
        return Vector3.Distance(particle.position, coveringPositions[index]) > modelSize * 0.1;
    }), 'Mist must drift away from its initial covering positions as it expands');
    for (let frame = 0; frame < 19 && !mesh.isDisposed(); frame++) {
        renderDeathFrame(scene, particles);
    }
    assert.equal(mesh.isDisposed(), true, 'The entire death effect must finish within 0.75 seconds');
    assert.equal(getRemovals(), 1);
    assert.equal(scene.particleSystems.length, 0);
    assert.equal(scene.textures.length, 0);
    assert.equal(scene.onAfterRenderObservable.hasObservers(), false);
});

test('covering particles sit in front of opaque geometry until the model is hidden', t => {
    const { scene, mesh, view } = createDeathView(t, scene => {
        const mesh = MeshBuilder.CreateBox('char-solid', { width: 4, height: 12, depth: 6 }, scene);
        mesh.position.set(25, 6, -30);
        const camera = new UniversalCamera('camera', new Vector3(25, 80, -120), scene);
        camera.setTarget(mesh.position);
        camera.getViewMatrix(true);
        scene.activeCamera = camera;
        return mesh;
    });
    const bounds = mesh.getHierarchyBoundingVectors();
    view.showDeath();
    const [particles] = scene.particleSystems;
    for (let frame = 0; frame < 8; frame++) {
        renderDeathFrame(scene, particles);
        assert.ok(particles.particles.every(particle => {
            return particle.position.y > bounds.max.y || particle.position.z < bounds.min.z;
        }), 'Particles must cover the front of the model instead of being hidden inside it');
    }
    assert.equal(mesh.isEnabled(), false);
    assert.ok(particles.particles.every(particle => particle.color.a === 1));
});

test('the accessories of the rifle follow the items, and leave with the player', t => {
    const { scene, characterViewModule } = createDeathView(t, scene => MeshBuilder.CreateBox('other-model', {}, scene));
    const view = createPlayerView(scene, characterViewModule, {}, { removeCharacter() {} });
    const getAccessories = () => scene.meshes.filter(({ name }) => name.startsWith('noproj-rifle-'));
    const getVisible = () => getAccessories().filter(mesh => mesh.isVisible).map(({ name }) => name.replace('noproj-rifle-', '')).sort();
    const show = rifleAccessories => {
        view.present({ ...idlePresentation, rifleAccessories });
        scene.onAfterAnimationsObservable.notifyObservers(scene);
    };
    show([]);
    assert.deepEqual(getVisible(), []);
    show(['scope', 'second-barrel', 'ice-canister']);
    assert.deepEqual(getVisible(), ['ice-canister', 'scope', 'second-barrel']);
    view.toggleVisibility();
    show(['scope']);
    assert.deepEqual(getVisible(), []);
    view.toggleVisibility();
    show(['scope']);
    assert.deepEqual(getVisible(), ['scope']);
    view.dispose();
    assert.equal(getAccessories().length, 0);
    assert.equal(scene.materials.some(({ name }) => name === 'rifle-accessory-material'), false);
});

test('player death stops its animation and aim indicator before the model disappears', t => {
    const { scene, characterViewModule } = createDeathView(t, scene => MeshBuilder.CreateBox('player-model', {}, scene));
    let animationStops = 0;
    let removals = 0;
    const view = createPlayerView(scene, characterViewModule, { Idle: { start() {}, stop: () => animationStops++ } }, { removeCharacter: () => removals++ });
    view.present({ ...idlePresentation, isFiring: true });
    const aimLine = scene.getMeshByName('noproj-aimLine');
    assert.equal(aimLine.isVisible, true);
    view.showDeath();
    assert.equal(animationStops, 1);
    assert.equal(aimLine.isVisible, false);
    assert.equal(view.mesh.isEnabled(), true);
    assert.equal(removals, 0);
    const [particles] = scene.particleSystems;
    for (let frame = 0; frame < 90 && !view.mesh.isDisposed(); frame++) {
        renderDeathFrame(scene, particles);
    }
    assert.equal(view.mesh.isDisposed(), true);
    assert.equal(aimLine.isDisposed(), true);
    assert.equal(removals, 1);
    assert.equal(scene.particleSystems.length, 0);
    assert.equal(scene.textures.length, 0);
});

test('disposing a character during death releases its cloud and render observer immediately', t => {
    const { scene, mesh, view, getRemovals } = createDeathView(t, scene => MeshBuilder.CreateBox('player', {}, scene));
    view.showDeath();
    renderDeathFrame(scene, scene.particleSystems[0]);
    view.dispose();
    view.dispose();
    scene.onAfterRenderObservable.notifyObservers(scene);
    assert.equal(mesh.isDisposed(), true);
    assert.equal(getRemovals(), 1);
    assert.equal(scene.particleSystems.length, 0);
    assert.equal(scene.textures.length, 0);
    assert.equal(scene.onAfterRenderObservable.hasObservers(), false);
});

test('round grounds lie flat at the center of their chunk and fade into the grass around', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        const { GG3DAsset } = loadTypeScript('../src/game/rendering/assets/gg-asset.ts');
        const { createSoftDisc } = loadTypeScript('../src/game/rendering/world/soft-disc.ts');
        const radius = 140;
        const fringe = 30;
        const mesh = createSoftDisc(scene, 'hamletGround', { radius, textureSize: 50, fringe });
        new GG3DAsset('hamletGround', mesh, { type: 'ground', isStatic: true, ignoreCollisions: true });
        // The world renderer places a ground at its chunk center, with no offset.
        const ground = mesh.createInstance('placed');
        ground.position.set(1000, 0, 500);
        ground.computeWorldMatrix(true);
        ground.refreshBoundingInfo();
        const { minimumWorld, maximumWorld } = ground.getBoundingInfo().boundingBox;
        assert.equal(minimumWorld.y, 0);
        assert.equal(maximumWorld.y, 0);
        for (const [min, max, center] of [[minimumWorld.x, maximumWorld.x, 1000], [minimumWorld.z, maximumWorld.z, 500]]) {
            assert.ok(center - max <= -(radius - fringe) && center - min >= radius - fringe, 'the ground covers its whole core');
            assert.ok(max - center <= radius + fringe && center - min <= radius + fringe, 'the fringe stays near the radius');
        }
        assert.equal(mesh.hasVertexAlpha, true);
        const alphas = new Set(mesh.getVerticesData('color').filter((_, index) => index % 4 === 3));
        assert.deepEqual([...alphas].sort(), [0, 1]);
        assert.equal(createSoftDisc(scene, 'plaza', { radius: 60, textureSize: 40, fringe: 0 }).hasVertexAlpha, false);
    }
    finally {
        engine.dispose();
    }
});

test('projectiles are drawn over the soft grounds and roads, and roads stay opaque where they meet another road', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        scene.useRightHandedSystem = true;
        const camera = new UniversalCamera('camera', new Vector3(0, 300, -300), scene);
        camera.setTarget(Vector3.Zero());
        camera.maxZ = 10000;
        const roadMaterial = new StandardMaterial('road', scene);
        const { createRoadMeshes } = loadTypeScript('../src/game/rendering/world/road-meshes.ts', {
            '../assets/assets': { AssetManager: { roadMaterial }, townGroundTextureSize: 50 },
        });
        const { createSoftDisc } = loadTypeScript('../src/game/rendering/world/soft-disc.ts');
        // The road center is closer to the camera than the projectile, which back-to-front sorting alone would draw first.
        const line = (from, to) => Array.from({ length: 41 }, (_, index) => ({ x: from.x + (to.x - from.x) * index / 40, y: from.y + (to.y - from.y) * index / 40 }));
        const [road, branch] = createRoadMeshes(scene, [
            { kind: 'main', width: 36, points: line({ x: -800, y: -250 }, { x: 800, y: -250 }) },
            // A right-angle branch, from the middle of the main road.
            { kind: 'branch', width: 36, points: line({ x: 0, y: -250 }, { x: 0, y: 150 }) },
        ]);
        const ground = createSoftDisc(scene, 'hamletGround', { radius: 140, textureSize: 50, fringe: 30 });
        ground.material = new StandardMaterial('ground', scene);
        ground.isVisible = false;
        ground.createInstance('hamlet').position.set(0, 0, -200);
        const projectileMaterial = new StandardMaterial('magic', scene);
        projectileMaterial.alpha = 0.9;
        const sphere = MeshBuilder.CreateSphere('projectile', { diameter: 1 }, scene);
        sphere.material = projectileMaterial;
        sphere.isVisible = false;
        sphere.createInstance('shot').position.set(0, 1.25, 200);

        const drawn = [];
        for (const mesh of [ground, road, branch, sphere]) {
            mesh.onBeforeRenderObservable.add(() => drawn.push(mesh.name));
        }
        scene.render();
        assert.equal(drawn.at(-1), 'projectile');
        assert.ok(drawn.indexOf('hamletGround') < drawn.indexOf('road0'), 'roads are drawn over the grounds');

        // Core alphas (strips 1 and 2) at the branch start, on the main road, and at its end, in a place.
        const alphas = branch.getVerticesData('color').filter((_, index) => index % 4 === 3);
        const perStrip = alphas.length / 4;
        assert.equal(alphas[perStrip], 1, 'the branch starts opaque on the main road');
        assert.equal(alphas[2 * perStrip - 1], 0, 'the branch fades into its place');
    }
    finally {
        engine.dispose();
    }
});

/** Enemy views of a scene, with a long box as the model of every type. */
function createEnemyFactory(scene) {
    const source = MeshBuilder.CreateBox('model', { width: 1, height: 2, depth: 4 }, scene);
    source.material = new StandardMaterial('model', scene);
    const crown = MeshBuilder.CreateBox('crown', {}, scene);
    const characterView = loadTypeScript('../src/game/rendering/characters/character-view.ts', { '../../runtime/game-runtime': { GameRuntime: { scene } } });
    const monsterView = loadTypeScript('../src/game/rendering/characters/monster-view.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
        '../lighting/lighting': { LightingManager: { getInstance: () => ({ shadowGenerator: { addShadowCaster() {} } }) } },
        './character-view': characterView,
    });
    const { EnemyView } = loadTypeScript('../src/game/rendering/characters/enemy-view.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
        '../assets/assets': {
            AssetManager: { getEnemyAsset: () => ({ mesh: source, scale: 10 }), getWorldAsset: () => ({ mesh: crown }) },
            projectileColors: { brute: new Color3(0.8, 0.1, 0.1) },
        },
        './monster-view': monsterView,
    });
    return (name, z = 0, appearance = {}) => new EnemyView(name, { type: 'brute', isElite: false, scale: 1, radius: 18, ...appearance }, { x: 0, y: 0, z }, { removeCharacter() {} });
}

const restingEnemy = { motion: 'idle', motionProgress: 0, movementSpeed: 0, attack: null, status: null };
const createAttack = (kind, phase, progress = 0.5) => ({
    ...restingEnemy,
    attack: { kind, phase, progress, direction: Math.PI / 2, isDirectionLocked: phase !== 'windup' || progress > 0.7, length: 280, volleyCount: phase === 'windup' ? 0 : 1, nextVolleyProgress: 0 },
});

test('death clouds and impacts are drawn over the roads, and stay hidden behind what is in front of them', t => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    const camera = new UniversalCamera('camera', new Vector3(0, 300, -300), scene);
    camera.setTarget(Vector3.Zero());
    camera.maxZ = 10000;
    const { createRoadMeshes } = loadTypeScript('../src/game/rendering/world/road-meshes.ts', {
        '../assets/assets': { AssetManager: { roadMaterial: new StandardMaterial('road', scene) }, townGroundTextureSize: 50 },
    });
    const [road] = createRoadMeshes(scene, [{ kind: 'main', width: 36, points: [{ x: -200, y: 0 }, { x: 200, y: 0 }] }]);
    const { createMarkMesh, createCircleShape } = loadTypeScript('../src/game/rendering/effects/telegraph-view.ts');
    const mark = createMarkMesh('mark', scene, createCircleShape(0));
    mark.scaling.setAll(20);
    mark.visibility = 0.5;
    const { CharacterDeathEffect } = loadTypeScript('../src/game/rendering/characters/character-death-effect.ts');
    new CharacterDeathEffect(MeshBuilder.CreateBox('enemy', { size: 10 }, scene), () => {});
    const { ImpactEffects } = loadTypeScript('../src/game/rendering/effects/impact-effects.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
        '../assets/assets': { AssetManager: { flareSprite: new RawTexture(null, 1, 1, 5, scene) } },
    });
    new ImpactEffects().play(Vector3.Zero(), new Color3(1, 0, 0));

    const drawn = [];
    for (const mesh of [road, mark]) {
        mesh.onBeforeRenderObservable.add(() => drawn.push(mesh.name));
    }
    for (const particles of scene.particleSystems) {
        particles.render = () => drawn.push(particles.name);
    }
    const clear = engine.clear.bind(engine);
    engine.clear = (color, ...buffers) => {
        drawn.push('clear');
        clear(color, ...buffers);
    };
    scene.render();
    assert.deepEqual(drawn.slice(drawn.lastIndexOf('clear') + 1), ['road0', 'noproj-telegraph-mark', 'enemy-death-cloud', 'impact'],
        'Particles come last, with the depth of the world');
});

test('an enemy is hit and blocked through its collider, whatever the shape of its model', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        scene.useRightHandedSystem = true;
        scene.collisionsEnabled = true;
        // The model is much deeper than the body.
        const create = createEnemyFactory(scene);
        const player = MeshBuilder.CreateBox('player', { size: 10 }, scene);
        player.position.set(0, 0, 100);
        player.computeWorldMatrix(true);
        const enemy = create('char-1', 0);
        const visual = scene.getMeshByName('noproj-char-1');
        assert.deepEqual([visual.isPickable, visual.checkCollisions, visual.scaling.x], [false, false, 10]);
        assert.equal(enemy.hasLineOfSight(player.position, 300), true);
        const ally = create('char-2', 50);
        assert.equal(enemy.hasLineOfSight(player.position, 300), false, 'An ally cuts the line');
        ally.dispose();

        const wall = MeshBuilder.CreateBox('wall', { width: 200, height: 50, depth: 10 }, scene);
        wall.position.z = -100;
        wall.checkCollisions = true;
        wall.computeWorldMatrix(true);
        for (let step = 0; step < 60; step++) {
            enemy.translate(0, -3);
        }
        assert.ok(enemy.position.z < -70 && enemy.position.z > -95 + 10, `stopped at ${enemy.position.z}`);
        assert.equal(enemy.position.y, 0);

        enemy.showDamage(10, 5, 10);
        assert.equal(visual.instancedBuffers.hitFlash.a, 0.8, 'The model flashes');
        enemy.dispose();
        assert.equal(visual.isDisposed(), true);
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});

test('the animations of an enemy never move nor resize its collider', t => {
    const engine = new NullEngine();
    engine.getDeltaTime = () => 16;
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    const enemy = createEnemyFactory(scene)('char-1', 0, { isElite: true });
    const visual = scene.getMeshByName('noproj-char-1');
    const { x, y, z } = enemy.mesh.getBoundingInfo().boundingBox.extendSize;
    const states = [
        restingEnemy,
        { ...restingEnemy, motion: 'moving', movementSpeed: 30 },
        { ...restingEnemy, motion: 'alert', motionProgress: 0.3 },
        { ...restingEnemy, motion: 'stunned', motionProgress: 0.5 },
        ...['shot', 'leap', 'fan', 'ring', 'salvo', 'snipe', 'charge'].flatMap(kind => ['windup', 'strike', 'recover'].map(phase => createAttack(kind, phase))),
    ];
    for (const state of states) {
        const shapes = new Set();
        for (let frame = 0; frame < 30; frame++) {
            enemy.present(state);
            shapes.add([...visual.scaling.asArray(), ...visual.position.asArray(), ...visual.rotation.asArray()].join());
            assert.ok(visual.position.y >= 0 && visual.scaling.asArray().every(scale => scale > 5 && scale < 15), 'The model keeps a credible shape');
        }
        assert.ok(shapes.size > 1, `${JSON.stringify(state)} is not animated`);
        assert.deepEqual(enemy.mesh.position.asArray(), [0, 0, 0]);
        assert.deepEqual(enemy.mesh.scaling.asArray(), [1, 1, 1]);
        enemy.mesh.computeWorldMatrix(true);
        const size = enemy.mesh.getBoundingInfo().boundingBox.extendSizeWorld;
        assert.deepEqual([size.x, size.y, size.z], [x, y, z]);
    }
});

test('an attack is announced on the ground during its windup only, and never blocks shots nor sight', t => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    const create = createEnemyFactory(scene);
    const getMark = () => scene.getMeshByName('noproj-telegraph-char-1');
    for (const kind of ['snipe', 'charge', 'leap', 'ring', 'salvo']) {
        for (const end of ['showDeath', 'dispose']) {
            const enemy = create('char-1', 40);
            enemy.present(restingEnemy);
            assert.equal(getMark(), null);
            enemy.present(createAttack(kind, 'windup', 0.2));
            const mark = getMark();
            assert.equal(mark.isVisible, true);
            assert.equal(mark.isPickable, false);
            const { visibility } = mark;
            enemy.present(createAttack(kind, 'windup', 0.9));
            assert.ok(mark.visibility > visibility, `${kind} gets more visible as it gets closer`);
            enemy.present(createAttack(kind, 'strike'));
            assert.equal(mark.isVisible, false);
            enemy.present(createAttack(kind, 'windup'));
            assert.equal(getMark(), mark, 'The mark is reused');
            assert.equal(mark.isVisible, true);
            // An attack given up halfway.
            enemy.present(restingEnemy);
            assert.equal(mark.isVisible, false);
            enemy.present(createAttack(kind, 'windup'));
            enemy[end]();
            assert.equal(getMark(), null, `The mark of ${kind} stays after ${end}`);
            enemy.dispose();
        }
    }
    const enemy = create('char-1', 40);
    enemy.present(createAttack('charge', 'windup', 0.9));
    getMark().computeWorldMatrix(true);
    const { minimumWorld, maximumWorld } = getMark().getBoundingInfo().boundingBox;
    assert.deepEqual([minimumWorld.x, maximumWorld.x, minimumWorld.z, maximumWorld.z].map(value => Math.round(value) + 0), [0, 298, 22, 58], 'The lane covers the charge');
    enemy.dispose();
});

test('the health bar of an enemy that has recovered disappears', t => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    const enemy = createEnemyFactory(scene)('char-1');
    enemy.showDamage(100, 60, 100);
    assert.ok(scene.getMeshByName('char-1-health-bar'));
    enemy.showRecovery();
    assert.equal(scene.getMeshByName('char-1-health-bar'), null);
    enemy.showDamage(100, 80, 100);
    assert.ok(scene.getMeshByName('char-1-health-bar'), 'A new wound shows it again');
});

test('the boss is animated without moving its body, and its marks and its wall never block shots', t => {
    const engine = new NullEngine();
    engine.getDeltaTime = () => 16;
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    const runtime = { GameRuntime: { scene } };
    const source = MeshBuilder.CreateBox('model', { width: 7.7, height: 6, depth: 7.5 }, scene);
    source.material = new StandardMaterial('model', scene);
    const drop = MeshBuilder.CreateSphere('drop', {}, scene);
    const assets = {
        AssetManager: { getEnemyAsset: () => ({ mesh: source, scale: 10 }), getProjectile: () => drop },
        projectileColors: { kingBlob: new Color3(0.7, 1, 0.3) },
    };
    const characterView = loadTypeScript('../src/game/rendering/characters/character-view.ts', { '../../runtime/game-runtime': runtime });
    const { BossView } = loadTypeScript('../src/game/rendering/characters/boss-view.ts', {
        '../../runtime/game-runtime': runtime,
        '../assets/assets': assets,
        '../effects/ground-marks-view': loadTypeScript('../src/game/rendering/effects/ground-marks-view.ts', { '../assets/assets': assets }),
        './enemy-view': { statusTints: { burn: { r: 1, g: 0.4, b: 0, a: 0.5 } } },
        './monster-view': loadTypeScript('../src/game/rendering/characters/monster-view.ts', {
            '../../runtime/game-runtime': runtime,
            '../lighting/lighting': { LightingManager: { getInstance: () => ({ shadowGenerator: { addShadowCaster() {} } }) } },
            './character-view': characterView,
        }),
    });
    const { ArenaWallView } = loadTypeScript('../src/game/rendering/effects/arena-wall-view.ts', { '../../runtime/game-runtime': runtime });
    const meshCount = scene.meshes.length;
    const boss = new BossView('char-king-blob', 38, { x: 0, y: 0, z: 0 }, { removeCharacter() {}, impacts: { play() {} } });
    const visual = scene.getMeshByName('noproj-char-king-blob');
    const resting = { motion: 'awake', motionProgress: 0, phase: 3, attack: null, volleyCount: 0, marks: [], status: null };
    const marks = [0.2, 0.8].map(progress => ({ position: { x: 60, y: 0, z: 0 }, radius: 24, progress, hasDrop: true }));
    const states = [
        ...['asleep', 'waking', 'changing'].map(motion => ({ ...resting, motion, motionProgress: 0.4 })),
        { ...resting, status: 'burn' },
        ...['ring', 'fan', 'slam', 'spiral', 'summon', 'rain'].flatMap(kind => ['announce', 'execute'].flatMap(step => [0, 0.5, 1]
            .map(progress => ({ ...resting, attack: { kind, step, progress }, marks })))),
    ];
    for (const state of states) {
        for (let frame = 0; frame < 20; frame++) {
            boss.present(state);
            assert.ok(visual.scaling.asArray().every(scale => scale > 5 && scale < 15) && visual.position.y >= 0, JSON.stringify(state));
        }
        assert.deepEqual(boss.mesh.position.asArray(), [0, 0, 0]);
    }
    const wall = new ArenaWallView({ x: 0, y: 0, z: 0 }, 205);
    const wallMesh = scene.getMeshByName('noproj-arena-wall');
    for (let frame = 0; frame < 60; frame++) {
        scene.onBeforeRenderObservable.notifyObservers(scene);
    }
    wallMesh.computeWorldMatrix(true);
    const { minimumWorld, maximumWorld } = wallMesh.getBoundingInfo().boundingBox;
    assert.ok(minimumWorld.y > -1 && maximumWorld.y > 30, 'The wall stands on the ground');
    const obstacles = scene.meshes.filter(mesh => mesh.name.startsWith('noproj-') && (mesh.isPickable || mesh.checkCollisions));
    assert.deepEqual(obstacles, []);
    wall.lower();
    for (let frame = 0; frame < 60; frame++) {
        scene.onBeforeRenderObservable.notifyObservers(scene);
    }
    assert.equal(wallMesh.isDisposed(), true);
    boss.dispose();
    assert.equal(scene.meshes.length, meshCount, 'Everything is released');
});

test('impacts reuse their particle systems and leave the shared texture alone', t => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    const texture = new RawTexture(null, 1, 1, 5, scene);
    const { ImpactEffects } = loadTypeScript('../src/game/rendering/effects/impact-effects.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
        '../assets/assets': { AssetManager: { flareSprite: texture } },
    });
    const impacts = new ImpactEffects();
    const play = count => {
        for (let index = 0; index < count; index++) {
            impacts.play(new Vector3(index, 0, 0), new Color3(1, 0, 0));
        }
    };
    play(10);
    assert.equal(scene.particleSystems.length, 10);
    for (let frame = 0; frame < 90; frame++) {
        scene.particleSystems.forEach(particles => particles.animate(true));
    }
    assert.ok(scene.particleSystems.every(particles => !particles.isStarted()), 'An impact ends by itself');
    play(10);
    assert.equal(scene.particleSystems.length, 10);
    play(200);
    assert.ok(scene.particleSystems.length <= 20);
    assert.equal(scene.textures.length, 1);
    impacts.dispose();
    assert.equal(scene.particleSystems.length, 0);
    assert.equal(scene.textures.includes(texture), true);
});

test('pickups spin toward the camera and chests vanish once open, without ever stopping a shot', t => {
    const engine = new NullEngine();
    engine.getDeltaTime = () => 50;
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    const source = MeshBuilder.CreateBox('model', {}, scene);
    const impacts = [];
    const dependencies = {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
        '../assets/assets': { AssetManager: { getPickupAsset: () => ({ mesh: source, scale: 10 }) } },
        '../lighting/lighting': { LightingManager: { getInstance: () => ({ shadowGenerator: { addShadowCaster() {} } }) } },
    };
    const { PickupView } = loadTypeScript('../src/game/rendering/loot/pickup-view.ts', dependencies);
    const { ChestView } = loadTypeScript('../src/game/rendering/loot/chest-view.ts', dependencies);

    const heart = new PickupView('pickup-1', 'heart', { x: 0, y: 0, z: 0 }, { play() {} });
    const heartMesh = scene.getMeshByName('noproj-pickup-1');
    for (let index = 0; index < 60; index++) {
        heart.present({ x: 5, y: 0, z: 6 });
        const top = Vector3.Up().applyRotationQuaternion(heartMesh.rotationQuaternion);
        assert.ok(top.z > 0.5 && Math.abs(top.x) < 1e-6, 'Its top leans away from the camera at any moment of the spin');
        assert.ok(heartMesh.position.y > 0);
    }
    assert.deepEqual([heartMesh.position.x, heartMesh.position.z], [5, 6]);

    const chest = new ChestView('chest-1', 'boss', { x: 0, y: 0, z: 0 }, { play: position => impacts.push(position) });
    const chestMesh = scene.getMeshByName('noproj-chest-1');
    const step = count => {
        for (let index = 0; index < count; index++) {
            scene.onBeforeRenderObservable.notifyObservers(scene);
        }
    };
    step(10);
    assert.deepEqual(chestMesh.scaling.asArray().map(value => Math.round(value * 100) / 100), [10, 10, 10]);
    assert.equal(scene.onBeforeRenderObservable.hasObservers(), false);
    for (const mesh of [heartMesh, chestMesh]) {
        assert.deepEqual([mesh.isPickable, mesh.checkCollisions], [false, false]);
    }
    chest.open();
    step(20);
    assert.equal(chestMesh.isDisposed(), true);
    assert.ok(impacts.length > 0);
    chest.dispose();
    heart.dispose();
    assert.equal(heartMesh.isDisposed(), true);
});
