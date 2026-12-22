import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { loadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { SpriteManager } from '@babylonjs/core/Sprites/spriteManager.js';
import type { BiomeAssetType, EnemyAsset, WeaponAsset, WorldAsset, ZoneAssetType } from '../../gameplay/world/asset-types.interface';
import { worldConfig } from '../../gameplay/world/world-config';
import type { WorldAssetRef } from '../../gameplay/world/world-items.interface';
import { BiomeType, ZoneType } from '../../gameplay/world/world-types';
import { modelDefinitions, modelsPath, texturesPath, type ModelDefinition, type ModelSlot } from './asset-catalog';
import { GG3DAsset, GGSpriteAsset, type GGAsset } from './gg-asset';
import { createSoftDisc, type SoftDiscOptions } from '../world/soft-disc';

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
    readonly weaponAssets: Map<WeaponAsset, GG3DAsset>;
    readonly biomeAssets: Record<BiomeType, BiomeAssetCollection>;
    readonly zoneAssets: Record<ZoneType, ZoneAssetCollection>;
    readonly projectile: Mesh;
    readonly flareTexture: Texture;
    readonly roadMaterial: StandardMaterial;
}

interface LoadedModel {
    definition: ModelDefinition;
    asset: GG3DAsset;
}

const groundTileSize = worldConfig.chunkSize / 2;
/** World units covered by one repeat of the town earth texture. */
export const townGroundTextureSize = 50;
/** Width of the band where a round ground fades into the grass. */
const groundFringe = 30;
/** Roads are a lighter earth than the town grounds they cross, camps a darker, trampled one. */
const roadTint = new Color3(1.2, 1.1, 0.95);
const campTint = new Color3(0.8, 0.75, 0.7);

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

    static get roadMaterial(): StandardMaterial {
        return this.getLibrary().roadMaterial;
    }

    static getWorldAsset(name: WorldAsset): GG3DAsset {
        return this.getRequiredAsset(this.getLibrary().worldAssets, name);
    }

    static getEnemyAsset(name: EnemyAsset): GG3DAsset {
        return this.getRequiredAsset(this.getLibrary().enemyAssets, name);
    }

    static getWeaponAsset(name: WeaponAsset): GG3DAsset {
        return this.getRequiredAsset(this.getLibrary().weaponAssets, name);
    }

    /** The visual variants of a biome or zone item, in catalog order. */
    static getVariants(asset: WorldAssetRef): readonly GGAsset[] {
        const library = this.getLibrary();
        const variants = asset.kind === 'biome' ? library.biomeAssets[asset.biome][asset.asset] : library.zoneAssets[asset.zone][asset.asset];
        if (variants.length === 0) {
            throw new Error(`Asset not loaded: ${asset.asset}`);
        }
        return variants;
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

        const animations: AnimationGroup[] = container.animationGroups;
        for (const animation of animations) {
            animation.enableBlending = true;
            animation.blendingSpeed = 0.06;
        }

        return { definition, asset: new GG3DAsset(definition.name, mesh, definition.settings, animations) };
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
            weaponAssets: new Map(),
            biomeAssets: {
                [BiomeType.forest]: { ground: [], tree: [], rock: [], flower: [], grass: [] },
            },
            zoneAssets: {
                [ZoneType.town]: this.createZoneCollection(),
                [ZoneType.hub]: this.createZoneCollection(),
                [ZoneType.hamlet]: this.createZoneCollection(),
                [ZoneType.camp]: this.createZoneCollection(),
            },
            projectile: this.createProjectile(scene),
            flareTexture: new Texture(`${texturesPath}/flare.png`, scene),
            roadMaterial: this.createEarthMaterial(scene, 'road', roadTint, { zOffset: 5 }),
        };

        for (const { definition, asset } of models) {
            this.register(library, definition.slot, asset);
        }
        this.createGrounds(scene, library);

        const grassSpriteManager = new SpriteManager('grassManager', `${texturesPath}/grass.png`, 10000, { width: 156, height: 153 }, scene);
        library.biomeAssets[BiomeType.forest].grass.push(new GGSpriteAsset('grass', grassSpriteManager, { width: 15, height: 15 }));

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
            case 'weapon':
                library.weaponAssets.set(slot.asset, asset);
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
        const tile = { type: 'ground', width: groundTileSize, height: groundTileSize, isStatic: true, isPickable: false } as const;

        const oceanMesh = MeshBuilder.CreateGround('ocean', { width: groundTileSize, height: groundTileSize }, scene);
        oceanMesh.material = this.createTexturedMaterial(scene, 'waterGround', 'water_texture.jpg');
        library.worldAssets.set('ocean', new GG3DAsset('ocean', oceanMesh, { ...tile, ignoreCollisions: true }));

        const forestGroundMesh = MeshBuilder.CreateGround('forestGround', { width: groundTileSize, height: groundTileSize }, scene);
        forestGroundMesh.material = this.createTexturedMaterial(scene, 'forestGround', 'forest/ground_texture.jpg', { zOffset: 20 });
        library.biomeAssets[BiomeType.forest].ground.push(new GG3DAsset('forestGround', forestGroundMesh, tile));

        // Grounds next to the grass fade into it over a wobbling fringe.
        const townGroundMaterial = (name: string) => this.createTexturedMaterial(scene, name, 'town/ground_texture.jpg', { zOffset: 10 });
        const townGround = this.createDiscGround(scene, 'townGround', { radius: 250, textureSize: townGroundTextureSize, fringe: groundFringe }, townGroundMaterial('townGround'), 'ground');
        library.zoneAssets[ZoneType.town].ground.push(townGround);

        const plazaMaterial = this.createTexturedMaterial(scene, 'plazaGround', 'town/plaza_ground_texture.jpg');
        const plazaGround = this.createDiscGround(scene, 'plazaGround', { radius: worldConfig.towns.plazaRadius, textureSize: 40, fringe: 0 }, plazaMaterial, 'item');
        library.zoneAssets[ZoneType.town].plazaGround.push(plazaGround);

        // The hub and the hamlets reuse the town models on a smaller ground.
        const hubGround = this.createDiscGround(scene, 'hubGround', { radius: worldConfig.hub.radius, textureSize: townGroundTextureSize, fringe: groundFringe }, townGroundMaterial('hubGround'), 'ground');
        library.zoneAssets[ZoneType.hub] = { ...library.zoneAssets[ZoneType.town], ground: [hubGround] };
        const hamletGround = this.createDiscGround(scene, 'hamletGround', { radius: worldConfig.sites.hamletRadius, textureSize: townGroundTextureSize, fringe: groundFringe }, townGroundMaterial('hamletGround'), 'ground');
        library.zoneAssets[ZoneType.hamlet] = { ...library.zoneAssets[ZoneType.town], ground: [hamletGround] };

        // Camps are trampled earth ringed with the forest rocks.
        const campGroundMaterial = this.createEarthMaterial(scene, 'campGround', campTint, { zOffset: 10 });
        const campGround = this.createDiscGround(scene, 'campGround', { radius: worldConfig.sites.campRadius, textureSize: townGroundTextureSize, fringe: groundFringe }, campGroundMaterial, 'ground');
        library.zoneAssets[ZoneType.camp] = { ...this.createZoneCollection(), ground: [campGround], rock: library.biomeAssets[BiomeType.forest].rock };
    }

    private static createZoneCollection(): ZoneAssetCollection {
        return { ground: [], plazaGround: [], house: [], center: [], tower: [], rock: [] };
    }

    /** A flat disc, placed at the center of its chunk. */
    private static createDiscGround(scene: Scene, name: string, options: SoftDiscOptions, material: StandardMaterial, type: 'ground' | 'item'): GG3DAsset {
        const mesh = createSoftDisc(scene, name, options);
        material.backFaceCulling = false;
        mesh.material = material;
        return new GG3DAsset(name, mesh, { type, isStatic: true, ignoreCollisions: true, isPickable: false, castsShadow: false });
    }

    private static createTexturedMaterial(scene: Scene, name: string, texture: string, options: { zOffset?: number } = {}): StandardMaterial {
        const material = new StandardMaterial(name, scene);
        material.diffuseTexture = new Texture(`${texturesPath}/${texture}`, scene);
        material.specularColor = new Color3(0, 0, 0);
        material.zOffset = options.zOffset ?? 0;
        return material;
    }

    /** The town earth texture, tinted. */
    private static createEarthMaterial(scene: Scene, name: string, tint: Color3, options: { zOffset?: number }): StandardMaterial {
        const material = this.createTexturedMaterial(scene, name, 'town/ground_texture.jpg', options);
        material.diffuseColor = tint;
        material.backFaceCulling = false;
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
