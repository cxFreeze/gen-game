import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
import '@babylonjs/core/Collisions/collisionCoordinator.js';
import { BehaviorSubject, EMPTY, NEVER, of } from 'rxjs';
import '@babylonjs/core/Animations/animatable.js';
import { createDuckModel, createRifleModel } from './duck-model.mjs';
import { loadTypeScript } from './load-typescript.mjs';

const idlePresentation = {
    hasMoved: false, isMoving: false, movementSpeed: 85, isRolling: false, rollDuration: 0.32, rifleDirection: 0, aimDirection: 0,
    isAimInArc: true, range: 250, isFiring: false, hasFired: false, hitProtection: 0,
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
        view.present({ ...idlePresentation, hasMoved: true, isMoving: true, isFiring: true });
        assert.deepEqual(movement, [false, true]);
        assert.equal(scene.getMeshByName('noproj-aimLine').isVisible, true);
        const meshCount = scene.meshes.length;
        const materialCount = scene.materials.length;
        view.showDamage(100, 75, 100);
        assert.equal(scene.meshes.length, meshCount, 'Player damage must not create a floating health bar');
        assert.equal(view.mesh.instancedBuffers.hitFlash, 1, 'Player damage must flash the player model');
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
        const state = { ...idlePresentation, aimDirection: direction, rifleDirection: direction, isFiring: true };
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
        view.present({ playerPosition: player.position });
        assert.equal(scene.activeCamera.position.y, introHeight, 'The intro is not interrupted by a still player');
        player.position.set(300, 0, 100);
        playerMoved$.next(true);
        view.present({ playerPosition: player.position });
        assert.equal(scene.activeCamera.position.x, 300);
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

test('an enemy is hit and blocked through its collider, whatever the shape of its model', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
        scene.useRightHandedSystem = true;
        scene.collisionsEnabled = true;
        // A long horn makes the model much deeper than the body.
        const source = MeshBuilder.CreateBox('model', { width: 1, height: 2, depth: 4 }, scene);
        source.material = new StandardMaterial('model', scene);
        const characterView = loadTypeScript('../src/game/rendering/characters/character-view.ts', { '../../runtime/game-runtime': { GameRuntime: { scene } } });
        const { EnemyView } = loadTypeScript('../src/game/rendering/characters/enemy-view.ts', {
            '../../runtime/game-runtime': { GameRuntime: { scene } },
            '../assets/assets': { AssetManager: { getEnemyAsset: () => ({ mesh: source, scale: 10 }) } },
            '../lighting/lighting': { LightingManager: { getInstance: () => ({ shadowGenerator: { addShadowCaster() {} } }) } },
            './character-view': characterView,
        });
        const player = MeshBuilder.CreateBox('player', { size: 10 }, scene);
        player.position.set(0, 0, 100);
        player.computeWorldMatrix(true);
        const create = (name, z) => new EnemyView(name, { type: 'brute', isElite: false, scale: 1, radius: 18 }, { x: 0, y: 0, z }, { removeCharacter() {} });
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
        assert.equal(visual.instancedBuffers.hitFlash, 1, 'The model flashes');
        enemy.dispose();
        assert.equal(visual.isDisposed(), true);
    }
    finally {
        scene.dispose();
        engine.dispose();
    }
});
