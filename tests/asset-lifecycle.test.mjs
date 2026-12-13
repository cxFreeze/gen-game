import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import { loadTypeScript } from './load-typescript.mjs';

/** A texture with no file, ready at once. */
class ReadyTexture extends Texture {
    constructor(_path, scene) {
        super(null, scene);
    }
    isReady() {
        return true;
    }
}

function createScene(t) {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    t.after(() => engine.dispose());
    return scene;
}

function createContainer(scene) {
    const container = new AssetContainer(scene);
    container.meshes.push(new Mesh('root', scene), MeshBuilder.CreateBox('model', {}, scene));
    return container;
}

function loadAssetManager(loadAssetContainerAsync) {
    const { AssetManager } = loadTypeScript('../src/game/rendering/assets/assets.ts', {
        './gg-asset': loadTypeScript('../src/game/rendering/assets/gg-asset.ts'),
        '@babylonjs/core/Loading/sceneLoader.js': { loadAssetContainerAsync },
        '@babylonjs/core/Materials/Textures/texture.js': { Texture: ReadyTexture },
        '@babylonjs/core/Sprites/spriteManager.js': { SpriteManager: class {} },
    });
    return AssetManager;
}

test('a cancelled asset loading releases its models without overwriting a new session', async t => {
    const scene = createScene(t);
    let releaseOldSession;
    const oldSessionGate = new Promise(resolve => releaseOldSession = resolve);
    const oldModels = [];
    const newModels = [];
    let isOldSession = true;
    const AssetManager = loadAssetManager(async () => {
        if (isOldSession) {
            await oldSessionGate;
            const container = createContainer(scene);
            oldModels.push(container.meshes[1]);
            return container;
        }
        const container = createContainer(scene);
        newModels.push(container.meshes[1]);
        return container;
    });

    const oldController = new AbortController();
    const oldLoading = AssetManager.loadAssets(scene, oldController.signal);
    const cancelled = assert.rejects(oldLoading, { name: 'AbortError' });
    oldController.abort();
    AssetManager.dispose();

    isOldSession = false;
    await AssetManager.loadAssets(scene, new AbortController().signal);
    const newAsset = AssetManager.getEnemyAsset('blob');
    releaseOldSession();
    await cancelled;
    await new Promise(resolve => setTimeout(resolve));

    assert.ok(oldModels.length > 0);
    assert.ok(oldModels.every(model => model.isDisposed()));
    assert.ok(newModels.every(model => !model.isDisposed()));
    assert.equal(AssetManager.getEnemyAsset('blob'), newAsset);

    AssetManager.dispose();
    assert.ok(newModels.every(model => model.isDisposed()));
    assert.throws(() => AssetManager.getEnemyAsset('blob'), /not loaded/);
});

test('an already aborted session never starts an asset request', async t => {
    const scene = createScene(t);
    let requestCount = 0;
    const AssetManager = loadAssetManager(async () => {
        requestCount++;
        return createContainer(scene);
    });
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(AssetManager.loadAssets(scene, controller.signal), { name: 'AbortError' });
    assert.equal(requestCount, 0);
});

test('ground assets survive a menu preview created during game asset loading', async t => {
    const gameScene = createScene(t);
    let resolvePlayer;
    const playerRequest = new Promise(resolve => resolvePlayer = resolve);
    const AssetManager = loadAssetManager(async (path, scene) => path.endsWith('/player.glb') ? playerRequest : createContainer(scene));
    t.after(() => AssetManager.dispose());

    const loading = AssetManager.loadAssets(gameScene, new AbortController().signal);
    const previewEngine = new NullEngine();
    const previewScene = new Scene(previewEngine);
    t.after(() => previewEngine.dispose());
    resolvePlayer(createContainer(gameScene));
    await loading;

    const grounds = [AssetManager.getWorldAsset('ocean'), AssetManager.getVariants({ kind: 'biome', biome: 1, asset: 'ground' })[0]];
    const instances = grounds.map(asset => asset.mesh.createInstance(`instance-${asset.name}`));
    for (const asset of grounds) {
        assert.equal(asset.mesh.getScene() === gameScene, true, `${asset.name} must belong to the game scene`);
        assert.equal(asset.mesh.material.getScene() === gameScene, true);
        assert.equal(asset.mesh.material.diffuseTexture.getScene() === gameScene, true);
        assert.equal(previewScene.meshes.includes(asset.mesh), false);
    }

    previewEngine.dispose();
    for (const mesh of [...grounds.map(asset => asset.mesh), ...instances]) {
        assert.equal(mesh.getScene() === gameScene, true);
        assert.equal(mesh.isDisposed(), false, `${mesh.name} must survive closing the preview`);
    }
});
