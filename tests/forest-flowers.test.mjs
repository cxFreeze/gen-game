import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { loadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import '@babylonjs/loaders/glTF/index.js';
import { loadTypeScript } from './load-typescript.mjs';

class ReadyTexture extends Texture {
    constructor(_path, scene) {
        super(null, scene);
    }
    isReady() {
        return true;
    }
}

test('both forest flowers load at ground level and allow characters to overlap while rocks block space', async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const runtime = { GameRuntime: { scene } };
    const assets = loadTypeScript('../src/game/rendering/assets/gg-asset.ts');
    const { AssetManager } = loadTypeScript('../src/game/rendering/assets/assets.ts', {
        './gg-asset': assets,
        '@babylonjs/core/Loading/sceneLoader.js': {
            // Forest models are the real files; other models are stand-in boxes.
            loadAssetContainerAsync: async path => {
                if (path.includes('/forest/')) {
                    return loadAssetContainerAsync(readFileSync(new URL(`../public/${path}`, import.meta.url)), scene, { pluginExtension: '.glb' });
                }
                const container = new AssetContainer(scene);
                container.meshes.push(new Mesh('root', scene), MeshBuilder.CreateBox('model', {}, scene));
                return container;
            },
        },
        '@babylonjs/core/Materials/Textures/texture.js': { Texture: ReadyTexture },
        '@babylonjs/core/Sprites/spriteManager.js': { SpriteManager: class {} },
    });
    try {
        await AssetManager.loadAssets(scene, new AbortController().signal);
        const { WorldRenderer } = loadTypeScript('../src/game/rendering/world/world-renderer.ts', {
            '../../runtime/game-runtime': runtime,
            '../assets/assets': { AssetManager },
            '../assets/gg-asset': assets,
            '../lighting/lighting': { LightingManager: {} },
        });
        const renderer = Object.create(WorldRenderer.prototype);
        renderer.itemCnt = 0;
        renderer.chunkSize = 500;
        renderer.lightingManager = { shadowGenerator: { addShadowCaster() {} } };
        renderer.layout = { getChunk: () => '0/0', isInWorldBounds: () => true };
        renderer.loadedChunksItems = { '0/0': { meshes: [], sprites: [] } };
        const character = MeshBuilder.CreateBox('character', { size: 20 }, scene);
        character.position.y = 10;
        character.computeWorldMatrix(true);

        const { AssetShapes } = loadTypeScript('../src/game/rendering/world/asset-shapes.ts', {
            '../assets/assets': { AssetManager },
            '../assets/gg-asset': assets,
        });
        const shapes = new AssetShapes();
        const flowerRef = { kind: 'biome', biome: 1, asset: 'flower' };
        const rockRef = { kind: 'biome', biome: 1, asset: 'rock' };
        const flowers = AssetManager.getVariants(flowerRef);
        assert.equal(flowers.length, 2);
        assert.equal(shapes.getShape(flowerRef, 0).isSolid, false);
        assert.equal(shapes.getShape(flowerRef, 1).isSolid, false);
        assert.equal(shapes.getShape(rockRef, 0).isSolid, true);
        for (const flower of flowers) {
            const mesh = renderer.drawItem(flower, 0, 0, 0);
            renderer.loadedChunksItems['0/0'].meshes = [{ mesh, asset: flower }];
            const bounds = mesh.getBoundingInfo().boundingBox;
            assert.ok(Math.abs(bounds.minimumWorld.y) < 0.001);
            assert.ok(Math.abs(bounds.maximumWorld.y - 12) < 0.001);
            assert.equal(mesh.checkCollisions, false);
            assert.equal(mesh.isPickable, false);
            assert.equal(mesh.intersectsMesh(character, true), true);
            assert.equal(renderer.isSpaceAvailable(character, 0, 0), true);
        }

        const rock = AssetManager.getVariants(rockRef)[0];
        const mesh = renderer.drawItem(rock, 0, 0, 0);
        renderer.loadedChunksItems['0/0'].meshes = [{ mesh, asset: rock }];
        assert.equal(renderer.isSpaceAvailable(character, 0, 0), false);
    }
    finally {
        AssetManager.dispose();
        scene.dispose();
        engine.dispose();
    }
});
