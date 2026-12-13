import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { loadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { SpriteManager } from '@babylonjs/core/Sprites/spriteManager.js';
import type { BiomeAssetType, EnemyAsset, WorldAsset, ZoneAssetType } from '../../gameplay/world/asset-types.interface';
import { worldConfig } from '../../gameplay/world/world-config';
import { BiomeType, ZoneType } from '../../gameplay/world/world-types';
import { Random } from '../../math/random';
import { modelDefinitions, modelsPath, texturesPath, type ModelDefinition, type ModelSlot } from './asset-catalog';
import { GG3DAsset, GGSpriteAsset } from './gg-asset';

interface BiomeAssetByType {
    ground: GG3DAsset;
    tree: GG3DAsset;
    rock: GG3DAsset;
    flower: GG3DAsset;
    grass: GGSpriteAsset;
}

type BiomeAssetCollection = {
    [AssetType in BiomeAssetType]: Array<BiomeAssetByType[AssetType]>;
};

type ZoneAssetCollection = {
    [AssetType in ZoneAssetType]: GG3DAsset[];
};

interface AssetLibrary {
    readonly worldAssets: Map<WorldAsset, GG3DAsset>;
    readonly enemyAssets: Map<EnemyAsset, GG3DAsset>;
    readonly biomeAssets: Record<BiomeType, BiomeAssetCollection>;
    readonly zoneAssets: Record<ZoneType, ZoneAssetCollection>;
    readonly projectile: Mesh;
    readonly flareTexture: Texture;
}

interface LoadedModel {
    definition: ModelDefinition;
    asset: GG3DAsset;
}

const groundTileSize = worldConfig.chunkSize / 2;

export class AssetManager {
    private static library: AssetLibrary | undefined;
    private static containers: AssetContainer[] = [];

    /** Loads every asset into the scene and waits until their textures and shaders are ready. */
    static async loadAssets(scene: Scene, signal: AbortSignal) {
        signal.throwIfAborted();
        const containers: AssetContainer[] = [];
        try {
            // Models download and decode in parallel; registration keeps the catalog order.
            const models = await Promise.all(modelDefinitions.map(definition => this.loadModel(scene, definition, containers, signal)));
            const library = this.createLibrary(scene, models);
            await this.waitUntilReady(scene, signal);
            this.dispose();
            this.library = library;
            this.containers = containers;
        }
        catch (error: unknown) {
            containers.forEach(container => container.dispose());
            throw error;
        }
    }

    static dispose() {
        this.containers.forEach(container => container.dispose());
        this.containers = [];
        this.library?.projectile.dispose();
        this.library?.flareTexture.dispose();
        this.library = undefined;
    }

    static get projectile(): Mesh {
        return this.getLibrary().projectile;
    }

    static get flareSprite(): Texture {
        return this.getLibrary().flareTexture;
    }

    static getWorldAsset(name: WorldAsset): GG3DAsset {
        return this.getRequiredAsset(this.getLibrary().worldAssets, name);
    }

    static getEnemyAsset(name: EnemyAsset): GG3DAsset {
        return this.getRequiredAsset(this.getLibrary().enemyAssets, name);
    }

    /** Picks one of the variants of a biome asset, always the same one for a given seed. */
    static getAsset<AssetType extends BiomeAssetType>(biome: BiomeType, name: AssetType, randSeed: string): BiomeAssetByType[AssetType] {
        return this.pickVariant(this.getLibrary().biomeAssets[biome][name], name, randSeed);
    }

    /** Picks one of the variants of a zone asset, always the same one for a given seed. */
    static getZoneAsset(zone: ZoneType, name: ZoneAssetType, randSeed: string): GG3DAsset {
        return this.pickVariant(this.getLibrary().zoneAssets[zone][name], name, randSeed);
    }

    static getFirstAsset<AssetType extends BiomeAssetType>(biome: BiomeType, name: AssetType): BiomeAssetByType[AssetType] {
        return this.getFirstVariant(this.getLibrary().biomeAssets[biome][name], name);
    }

    static getFirstZoneAsset(zone: ZoneType, name: ZoneAssetType): GG3DAsset {
        return this.getFirstVariant(this.getLibrary().zoneAssets[zone][name], name);
    }

    private static getLibrary(): AssetLibrary {
        if (!this.library) {
            throw new Error('Assets are not loaded');
        }
        return this.library;
    }

    private static getRequiredAsset<AssetType extends string>(assets: ReadonlyMap<AssetType, GG3DAsset>, name: AssetType): GG3DAsset {
        const asset = assets.get(name);
        if (!asset) {
            throw new Error(`Asset not loaded: ${name}`);
        }
        return asset;
    }

    private static pickVariant<Asset>(variants: readonly Asset[], name: string, randSeed: string): Asset {
        if (variants.length <= 1) {
            return this.getFirstVariant(variants, name);
        }
        return variants[Random.pickIndex(`${randSeed}rndast`, variants.length)];
    }

    private static getFirstVariant<Asset>(variants: readonly Asset[], name: string): Asset {
        if (variants.length === 0) {
            throw new Error(`Asset not loaded: ${name}`);
        }
        return variants[0];
    }

    // LOADING

    private static async loadModel(scene: Scene, definition: ModelDefinition, containers: AssetContainer[], signal: AbortSignal): Promise<LoadedModel> {
        const path = `${modelsPath}/${definition.file}`;
        const container = await loadAssetContainerAsync(path, scene);
        if (signal.aborted) {
            container.dispose();
            signal.throwIfAborted();
        }
        containers.push(container);

        const mesh = this.mergeModelMeshes(container, path);
        if (definition.shouldRecenter) {
            const bounds = mesh.getBoundingInfo().boundingBox;
            mesh.bakeTransformIntoVertices(Matrix.Translation(-bounds.center.x, -bounds.minimum.y, -bounds.center.z));
        }
        let scale = definition.settings.scale;
        if (definition.targetHeight !== undefined) {
            const bounds = mesh.getBoundingInfo().boundingBox;
            scale = definition.targetHeight / (bounds.maximumWorld.y - bounds.minimumWorld.y);
        }

        const animations: AnimationGroup[] = container.animationGroups;
        for (const animation of animations) {
            animation.enableBlending = true;
            animation.blendingSpeed = 0.06;
        }

        return { definition, asset: new GG3DAsset(definition.name, mesh, { ...definition.settings, scale }, animations) };
    }

    private static mergeModelMeshes(container: AssetContainer, path: string): Mesh {
        // The first mesh is the glTF root node.
        const meshes = container.meshes.slice(1).filter((mesh): mesh is Mesh => mesh instanceof Mesh);
        if (meshes.length === 0) {
            throw new Error(`No mesh found in 3D asset: ${path}`);
        }
        if (meshes.length === 1) {
            return meshes[0];
        }

        // Some models mix parts with and without normals or texture coordinates.
        const hasNormals = meshes.some(mesh => mesh.isVerticesDataPresent(VertexBuffer.NormalKind));
        const hasUVs = meshes.some(mesh => mesh.isVerticesDataPresent(VertexBuffer.UVKind));
        for (const mesh of meshes) {
            if (hasNormals && !mesh.isVerticesDataPresent(VertexBuffer.NormalKind)) {
                mesh.createNormals(false);
            }
            if (hasUVs && !mesh.isVerticesDataPresent(VertexBuffer.UVKind)) {
                mesh.setVerticesData(VertexBuffer.UVKind, new Float32Array(mesh.getTotalVertices() * 2));
            }
        }

        const mesh = Mesh.MergeMeshes(meshes, true, true, undefined, false, true);
        if (!mesh) {
            throw new Error(`Unable to merge meshes from 3D asset: ${path}`);
        }
        return mesh;
    }

    private static waitUntilReady(scene: Scene, signal: AbortSignal): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            const onAbort = () => reject(signal.reason);
            const onReady = () => {
                signal.removeEventListener('abort', onAbort);
                resolve();
            };
            signal.addEventListener('abort', onAbort, { once: true });
            // A resource that never gets ready must not block the game forever.
            scene.onReadyTimeoutObservable.addOnce(onReady);
            scene.executeWhenReady(onReady);
        });
    }

    // LIBRARY

    private static createLibrary(scene: Scene, models: readonly LoadedModel[]): AssetLibrary {
        const library: AssetLibrary = {
            worldAssets: new Map(),
            enemyAssets: new Map(),
            biomeAssets: {
                [BiomeType.forest]: { ground: [], tree: [], rock: [], flower: [], grass: [] },
            },
            zoneAssets: {
                [ZoneType.town]: { ground: [], plazaGround: [], house: [], center: [], tower: [] },
            },
            projectile: this.createProjectile(scene),
            flareTexture: new Texture(`${texturesPath}/flare.png`, scene),
        };

        for (const { definition, asset } of models) {
            this.register(library, definition.slot, asset);
        }
        this.createGrounds(scene, library);

        const grassSpriteManager = new SpriteManager('grassManager', `${texturesPath}/grass.png`, 10000, { width: 156, height: 153 }, scene);
        library.biomeAssets[BiomeType.forest].grass.push(new GGSpriteAsset('grass', grassSpriteManager, {
            width: 15,
            height: 15,
            safeZone: 10,
            displacementRatio: 0.2,
            sizeRatio: 0.3,
        }));

        return library;
    }

    private static register(library: AssetLibrary, slot: ModelSlot, asset: GG3DAsset) {
        switch (slot.kind) {
            case 'world':
                library.worldAssets.set(slot.asset, asset);
                break;
            case 'enemy':
                library.enemyAssets.set(slot.asset, asset);
                break;
            case 'biome':
                library.biomeAssets[slot.biome][slot.asset].push(asset);
                break;
            case 'zone':
                library.zoneAssets[slot.zone][slot.asset].push(asset);
                break;
        }
    }

    private static createGrounds(scene: Scene, library: AssetLibrary) {
        const tile = { type: 'ground', width: groundTileSize, height: groundTileSize, safeZone: groundTileSize, isStatic: true, isPickable: false } as const;

        const oceanMesh = MeshBuilder.CreateGround('ocean', { width: groundTileSize, height: groundTileSize }, scene);
        oceanMesh.material = this.createTexturedMaterial(scene, 'waterGround', 'water_texture.jpg');
        library.worldAssets.set('ocean', new GG3DAsset('ocean', oceanMesh, { ...tile, ignoreCollisions: true }));

        const forestGroundMesh = MeshBuilder.CreateGround('forestGround', { width: groundTileSize, height: groundTileSize }, scene);
        forestGroundMesh.material = this.createTexturedMaterial(scene, 'forestGround', 'forest/ground_texture.jpg', { zOffset: 20 });
        library.biomeAssets[BiomeType.forest].ground.push(new GG3DAsset('forestGround', forestGroundMesh, tile));

        const townGround = this.createDiscGround(scene, 'townGround', 250, 128, 'town/ground_texture.jpg', { uvScale: 10, zOffset: 10 }, 'ground');
        library.zoneAssets[ZoneType.town].ground.push(townGround);

        const plazaGround = this.createDiscGround(scene, 'plazaGround', 60, 48, 'town/plaza_ground_texture.jpg', { uvScale: 3 }, 'item');
        library.zoneAssets[ZoneType.town].plazaGround.push(plazaGround);
    }

    private static createDiscGround(scene: Scene, name: string, radius: number, tessellation: number, texture: string, textureOptions: { uvScale?: number; zOffset?: number }, type: 'ground' | 'item'): GG3DAsset {
        const mesh = MeshBuilder.CreateDisc(name, { radius, tessellation }, scene);
        mesh.material = this.createTexturedMaterial(scene, name, texture, textureOptions);
        const asset = new GG3DAsset(name, mesh, { type, isStatic: true, ignoreCollisions: true, isPickable: false, castsShadow: false });
        // Laid flat after its size and pivot are measured, as town placement expects.
        mesh.rotation.x = Math.PI / 2;
        return asset;
    }

    private static createTexturedMaterial(scene: Scene, name: string, texture: string, options: { uvScale?: number; zOffset?: number } = {}): StandardMaterial {
        const material = new StandardMaterial(name, scene);
        const diffuseTexture = new Texture(`${texturesPath}/${texture}`, scene);
        if (options.uvScale !== undefined) {
            diffuseTexture.uScale = options.uvScale;
            diffuseTexture.vScale = options.uvScale;
        }
        material.diffuseTexture = diffuseTexture;
        material.specularColor = new Color3(0, 0, 0);
        material.zOffset = options.zOffset ?? 0;
        return material;
    }

    private static createProjectile(scene: Scene): Mesh {
        const projectile = MeshBuilder.CreateSphere('projectile', { diameter: 1 }, scene);
        projectile.isVisible = false;
        projectile.isPickable = false;

        const noiseTexture = new Texture(`${texturesPath}/noise.png`, scene);
        noiseTexture.uScale = 1.5;
        noiseTexture.vScale = 1.5;
        noiseTexture.level = 0.6;

        const magicMaterial = new StandardMaterial('magicMaterial', scene);
        magicMaterial.diffuseColor = new Color3(0.9, 0.3, 1);
        magicMaterial.emissiveColor = new Color3(0.8, 0.3, 0.3);
        magicMaterial.alpha = 0.9;
        magicMaterial.diffuseTexture = noiseTexture;
        magicMaterial.backFaceCulling = false;
        projectile.material = magicMaterial;
        return projectile;
    }
}
