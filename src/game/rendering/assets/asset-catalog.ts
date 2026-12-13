import type { Biome3DAssetType, EnemyAsset, WorldAsset, ZoneAssetType } from '../../gameplay/world/asset-types.interface';
import { BiomeType, ZoneType } from '../../gameplay/world/world-types';
import type { Asset3DSettings } from './gg-asset';

export const modelsPath = './3d';
export const texturesPath = './textures';
export const playerModelPath = `${modelsPath}/player.glb`;

/** Where a loaded model is registered; models sharing a slot are variants picked at random when the world is filled. */
export type ModelSlot =
    | { kind: 'world'; asset: WorldAsset }
    | { kind: 'enemy'; asset: EnemyAsset }
    | { kind: 'biome'; biome: BiomeType; asset: Biome3DAssetType }
    | { kind: 'zone'; zone: ZoneType; asset: ZoneAssetType };

export interface ModelDefinition {
    name: string;
    /** Path of the .glb file inside the models folder. */
    file: string;
    slot: ModelSlot;
    settings: Asset3DSettings;
    /** Moves the origin to the base center, for models exported off-center. */
    shouldRecenter?: boolean;
    /** World height of the model; replaces settings.scale. */
    targetHeight?: number;
}

const forest = (asset: Biome3DAssetType): ModelSlot => ({ kind: 'biome', biome: BiomeType.forest, asset });
const town = (asset: ZoneAssetType): ModelSlot => ({ kind: 'zone', zone: ZoneType.town, asset });

const tree: Asset3DSettings = { isStatic: true, scale: 75, safeZone: 50, displacementRatio: 0.2, sizeRatio: 0.4, maxVerticalDisplacement: 0.1 };
const rock: Asset3DSettings = { isStatic: true, safeZone: 20, displacementRatio: 0.2, sizeRatio: 0.4, maxVerticalDisplacement: 0.3 };
const flower: Asset3DSettings = { isStatic: true, safeZone: 25, displacementRatio: 0.2, sizeRatio: 0.3, ignoreCollisions: true, isPickable: false, castsShadow: false };
const house: Asset3DSettings = { isStatic: true, safeZone: 80, displacementRatio: 0.3, sizeRatio: 0.2 };
const townCenter: Asset3DSettings = { isStatic: true, safeZone: 100, rotation: Math.PI, colliderSize: 0.9 };

/** Every .glb model of the game. Register new models here; the order of variants in a slot is part of world generation. */
export const modelDefinitions: readonly ModelDefinition[] = [
    { name: 'player', file: 'player.glb', slot: { kind: 'world', asset: 'player' }, settings: { type: 'player', scale: 13 } },
    { name: 'fence', file: 'fence.glb', slot: { kind: 'world', asset: 'fence' }, settings: { isStatic: true, scale: 22, ignoreCollisions: true, isPickable: false, castsShadow: false } },
    { name: 'blob', file: 'enemies/blob.glb', slot: { kind: 'enemy', asset: 'blob' }, settings: { scale: 10 } },

    { name: 'tree1', file: 'forest/tree1.glb', slot: forest('tree'), settings: tree },
    { name: 'tree2', file: 'forest/tree2.glb', slot: forest('tree'), settings: tree },
    { name: 'rock1', file: 'forest/rock1.glb', slot: forest('rock'), settings: { ...rock, scale: 5 } },
    { name: 'rock2', file: 'forest/rock2.glb', slot: forest('rock'), settings: { ...rock, scale: 10 } },
    { name: 'flower1', file: 'forest/flower1.glb', slot: forest('flower'), settings: flower, shouldRecenter: true, targetHeight: 12 },
    { name: 'flower2', file: 'forest/flower2.glb', slot: forest('flower'), settings: flower, shouldRecenter: true, targetHeight: 12 },

    { name: 'house1', file: 'town/house1.glb', slot: town('house'), settings: { ...house, scale: 80, colliderSize: 0.85 } },
    { name: 'house2', file: 'town/house2.glb', slot: town('house'), settings: { ...house, scale: 80, colliderSize: 0.9 } },
    { name: 'house3', file: 'town/house3.glb', slot: town('house'), settings: { ...house, scale: 60, colliderSize: 0.9 } },
    { name: 'tower', file: 'town/tower.glb', slot: town('tower'), settings: { isStatic: true, scale: 100, safeZone: 500, displacementRatio: 0.8, sizeRatio: 0.1, colliderSize: 0.8 } },
    { name: 'center1', file: 'town/statue1.glb', slot: town('center'), settings: { ...townCenter, scale: 12 } },
    { name: 'center2', file: 'town/statue2.glb', slot: town('center'), settings: { ...townCenter, scale: 20 } },
];
