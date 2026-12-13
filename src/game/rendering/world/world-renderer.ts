import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Sprite } from '@babylonjs/core/Sprites/sprite.js';
import { worldConfig } from '../../gameplay/world/world-config';
import type { WorldItemPlacement } from '../../gameplay/world/world-items.interface';
import type { WorldLayout } from '../../gameplay/world/world-layout';
import { Random } from '../../math/random';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager } from '../assets/assets';
import { GG3DAsset, GGSpriteAsset, type GGAsset } from '../assets/gg-asset';
import { LightingManager } from '../lighting/lighting';
import { renderConfig } from '../scene/render-config';
import { isMeshInChunkBounds } from './chunk-bounds';
import type { LoadedMesh, LoadedSprite, PreLoadedItem } from './chunk-types.interface';
import { RenderQueue } from './render-queue';
import { createRoadMeshes } from './road-meshes';

/** Sprites sink slightly so that their bottom edge never floats above the ground. */
const spriteGroundOffset = -1;
const spriteFlipChance = 0.3;

const waveSpeed = 0.4;
const waveAmplitude = 0.05;
const waveFrequency = 10;

/** Draws the items that gameplay places in each chunk, with the ground tiles, the roads and the world fences. */
export class WorldRenderer {

    private itemCnt = 0;

    private readonly chunkSize = worldConfig.chunkSize;

    private readonly loadedChunksItems: { [key: string]: { meshes: LoadedMesh[], sprites: LoadedSprite[] } } = {};
    private readonly preLoadedChunksItems: { [key: string]: PreLoadedItem[] } = {};
    private readonly renderQueue = new RenderQueue(renderConfig.itemLoadBatchSize, renderConfig.framesWithoutDraw);
    private readonly lightingManager = LightingManager.getInstance();
    private readonly roadMeshes: Mesh[];

    private static instance: WorldRenderer | undefined;
    static dispose() {
        if (this.instance) {
            this.instance.renderQueue.clear();
            this.instance.roadMeshes.forEach(mesh => mesh.dispose());
        }
        this.instance = undefined;
    }
    static getInstance(): WorldRenderer {
        if (!this.instance) {
            throw new Error('The world renderer is not initialized');
        }
        return this.instance;
    }

    static initialize(layout: WorldLayout) {
        this.instance = new WorldRenderer(layout);
    }

    private constructor(private readonly layout: WorldLayout) {
        this.initRenderLoopExtras();

        this.loadFences();
        this.roadMeshes = createRoadMeshes(GameRuntime.scene, layout.roadNetwork.roads);
    }

    private initRenderLoopExtras() {
        GameRuntime.scene.onBeforeRenderObservable.add(() => {
            if (this.renderQueue.processFrame()) {
                GameRuntime.finishLoading();
            }
            this.animateSprites();
        });
    }

    /** Sways the grass sprites with a slow wave. */
    private animateSprites() {
        const time = performance.now() * 0.002;
        for (const chunk in this.loadedChunksItems) {
            if (!Object.hasOwn(this.loadedChunksItems, chunk)) {
                continue;
            }
            const sprites = this.loadedChunksItems[chunk].sprites;
            for (let spriteIndex = 0; spriteIndex < sprites.length; spriteIndex++) {
                const sprite = sprites[spriteIndex].sprite;
                const x = sprite.position.x;
                const z = sprite.position.z;
                sprite.angle = Math.sin(x * waveFrequency + time * waveSpeed) * Math.cos(z * waveFrequency + time * waveSpeed) * waveAmplitude;
            }
        }
    }

    // CHUNKS

    unloadChunk(chunk: string, onUnloaded: () => void, shouldUnload: () => boolean) {
        if (!this.loadedChunksItems[chunk]) {
            onUnloaded();
            return;
        }

        this.renderQueue.enqueue(() => {
            if (!shouldUnload()) {
                return;
            }
            if (!this.loadedChunksItems[chunk]) {
                onUnloaded();
                return;
            }

            this.loadedChunksItems[chunk].meshes.forEach((item) => {
                this.deleteMeshFromScene(item.mesh);
            });

            this.loadedChunksItems[chunk].sprites.forEach((item) => {
                this.deleteSpriteFromScene(item.sprite);
            });
            delete this.loadedChunksItems[chunk];
            onUnloaded();
        });
    }

    loadChunk(chunk: string, items: readonly WorldItemPlacement[]) {
        if (this.loadedChunksItems[chunk]) {
            return;
        }
        this.loadedChunksItems[chunk] = { meshes: [], sprites: [] };
        const [x, y] = chunk.split('/').map((val) => parseInt(val));

        if (!this.layout.isInWorldBounds(x, y)) {
            this.loadGround(x, y, AssetManager.getWorldAsset('ocean'));
            return;
        }
        this.loadGround(x, y);
        this.loadPreLoadedItems(chunk);

        for (const item of items) {
            this.renderQueue.enqueue(() => this.drawPlacement(chunk, item));
        }
    }

    private loadGround(chunkX: number, chunkY: number, asset: GG3DAsset | null = null): void {
        const groundVariants = AssetManager.getVariants({ kind: 'biome', biome: this.layout.biome, asset: this.layout.ground });
        const bound = this.chunkSize / 2;
        let xIndex = -bound;

        while (xIndex < bound) {
            let widestTile = 0;
            let yIndex = -bound;

            while (yIndex < bound) {
                const absX = chunkX + xIndex;
                const absY = chunkY + yIndex;
                const tile = asset ?? this.pickGroundTile(groundVariants, absX, absY);
                yIndex += tile.height;
                widestTile = Math.max(widestTile, tile.width);

                const ground = tile.mesh.createInstance(tile.name + this.itemCnt);
                this.itemCnt++;
                ground.position.set(absX + tile.width / 2, 0, absY + tile.height / 2);
                this.optimizeStaticMesh(ground, tile);
                this.loadedChunksItems[`${chunkX}/${chunkY}`].meshes.push({ mesh: ground, asset: tile });
            }
            xIndex += widestTile;
        }
    }

    private pickGroundTile(variants: readonly GGAsset[], x: number, y: number): GG3DAsset {
        const tile = variants.length > 1 ? variants[Random.pickIndex(`ground${x}${y}rndast`, variants.length)] : variants[0];
        if (!(tile instanceof GG3DAsset)) {
            throw new Error('Ground tiles must be 3D assets');
        }
        return tile;
    }

    /** Lines the world edges with fences, drawn with the chunk they stand in. */
    private loadFences() {
        const fence = AssetManager.getWorldAsset('fence');

        const length = worldConfig.safeDrawWorldSize.length + 20;
        const height = worldConfig.safeDrawWorldSize.height + 20;
        const baseFenceWidth = fence.sizeX * fence.scale;

        // Stretch the fences slightly so that a whole number of them fits each side.
        const drawSide = (sideLength: number, place: (along: number) => { x: number; y: number }, rotate: number) => {
            const fenceWidth = sideLength / Math.floor(sideLength / baseFenceWidth);
            const sizeRatio = fenceWidth / baseFenceWidth;
            for (let along = -sideLength / 2 + fenceWidth / 2; along < sideLength / 2; along += fenceWidth) {
                this.addToPreLoadedItems({ asset: fence, ...place(along), z: 0, sizeRatio, rotate });
            }
        };

        drawSide(height, along => ({ x: -length / 2, y: along }), Math.PI / 2);
        drawSide(height, along => ({ x: length / 2, y: along }), Math.PI / 2);
        drawSide(length, along => ({ x: along, y: -height / 2 }), 0);
        drawSide(length, along => ({ x: along, y: height / 2 }), 0);
    }

    private addToPreLoadedItems(item: PreLoadedItem): void {
        const chunk = this.layout.getChunk(item.x, item.y);
        this.preLoadedChunksItems[chunk] ??= [];
        this.preLoadedChunksItems[chunk].push(item);
    }

    private loadPreLoadedItems(chunk: string) {
        for (const item of this.preLoadedChunksItems[chunk] ?? []) {
            this.renderQueue.enqueue(() => {
                const mesh = this.drawItem(item.asset, item.x, item.y, item.z, item.sizeRatio, item.rotate);
                this.loadedChunksItems[chunk]?.meshes.push({ mesh, asset: item.asset });
            });
        }
    }

    // DRAWING

    private drawPlacement(chunk: string, placement: WorldItemPlacement) {
        const chunkItems = this.loadedChunksItems[chunk];
        if (!chunkItems) {
            return;
        }
        const asset = AssetManager.getVariants(placement.asset)[placement.variant];
        if (asset instanceof GG3DAsset) {
            const mesh = this.drawItem(asset, placement.x, placement.y, placement.z, placement.sizeRatio, placement.rotation);
            chunkItems.meshes.push({ mesh, asset });
        }
        else if (asset instanceof GGSpriteAsset) {
            const sprite = this.drawSprite(asset, placement.x, placement.y, placement.z, placement.sizeRatio);
            chunkItems.sprites.push({ sprite, asset });
        }
    }

    /** Places an instance of the asset, turned around the vertical axis. */
    private drawItem(asset: GG3DAsset, x: number, y: number, z: number, sizeRatio: number = 1, rotate: number = 0): InstancedMesh {
        const item = asset.mesh.createInstance(asset.name + this.itemCnt);
        this.itemCnt++;

        item.scaling.setAll(asset.scale * sizeRatio);
        item.position.set(x, z, y);
        item.rotation.y = rotate;
        item.rotationQuaternion = null;

        item.checkCollisions = asset.checkCollisions;
        item.isPickable = asset.isPickable;
        item.alwaysSelectAsActiveMesh = false;

        if (asset.collider) {
            const collider = asset.collider.createInstance(`${asset.name}collider${this.itemCnt}`);
            collider.parent = item;
            collider.isVisible = false;
            collider.isPickable = false;
            collider.checkCollisions = true;
            collider.alwaysSelectAsActiveMesh = false;
        }

        if (asset.castsShadow) {
            this.lightingManager.shadowGenerator.addShadowCaster(item);
        }

        item.computeWorldMatrix(true);
        this.optimizeStaticMesh(item, asset);

        return item;
    }

    /** Static assets never move: their materials are frozen once at load, and here their placement. */
    private optimizeStaticMesh(mesh: AbstractMesh, asset: GG3DAsset): void {
        if (!asset.isStatic) {
            return;
        }

        for (const staticMesh of [mesh, ...mesh.getChildMeshes()]) {
            staticMesh.freezeWorldMatrix();
            staticMesh.doNotSyncBoundingInfo = true;
        }
    }

    private drawSprite(asset: GGSpriteAsset, x: number, y: number, z: number, sizeRatio: number): Sprite {
        const sprite = new Sprite(asset.name + this.itemCnt, asset.sprite);
        this.itemCnt++;

        sprite.size = asset.height * asset.scale * sizeRatio;
        sprite.position.set(x, sprite.size / 2 + z + spriteGroundOffset, y);
        sprite.invertU = Random.randomBool(`${asset.name}invert${x}${y}`, spriteFlipChance);

        return sprite;
    }

    // UTILS

    /** Whether a character mesh can stand at this position without overlapping a solid item of its chunk. */
    isSpaceAvailable(mesh: AbstractMesh, x: number, y: number): boolean {
        if (!this.layout.isInWorldBounds(x, y)) {
            return false;
        }

        const chunk = this.layout.getChunk(x, y);
        const [chunkX, chunkY] = chunk.split('/').map((val) => parseInt(val));
        if (!isMeshInChunkBounds(mesh, chunkX, chunkY, this.chunkSize)) {
            return false;
        }

        const items = this.loadedChunksItems[chunk]?.meshes ?? [];
        return !items.some(item => item.asset.type !== 'ground' && !item.asset.ignoreCollisions && mesh.intersectsMesh(item.mesh, true));
    }

    private deleteMeshFromScene(mesh: AbstractMesh) {
        // dispose() already removes the mesh (and its collider child) from the scene and the shadow casters.
        mesh.dispose();
    }

    private deleteSpriteFromScene(sprite: Sprite) {
        sprite.dispose();
    }

}
