import type { NpcId } from '../../gameplay/npcs/npc.interface';
import type { Biome3DAssetType, BossAsset, EnemyAsset, PickupAsset, WeaponAsset, WorldAsset, ZoneAssetType } from '../../gameplay/world/asset-types.interface';
import { BiomeType, ZoneType } from '../../gameplay/world/world-types';
import type { Asset3DSettings } from './gg-asset';

export const modelsPath = './3d';
export const texturesPath = './textures';
export const playerModelPath = `${modelsPath}/player.glb`;
export const rifleModelPath = `${modelsPath}/weapons/rifle.glb`;

const playerScale = 13;

/** Where a loaded model is registered; models sharing a slot are variants picked at random when the world is filled. */
export type ModelSlot =
    | { kind: 'world'; asset: WorldAsset }
    | { kind: 'enemy'; asset: EnemyAsset | BossAsset }
    /** A villager, one model each. */
    | { kind: 'npc'; asset: NpcId }
    /** Held by a character: modeled in the units of the model that holds it. */
    | { kind: 'weapon'; asset: WeaponAsset }
    /** On the ground, for the player to take or open. */
    | { kind: 'pickup'; asset: PickupAsset }
    | { kind: 'biome'; biome: BiomeType; asset: Biome3DAssetType }
    | { kind: 'zone'; zone: ZoneType; asset: ZoneAssetType };

export interface ModelDefinition {
    name: string;
    /** Path of the .glb file inside the models folder. */
    file: string;
    slot: ModelSlot;
    settings: Asset3DSettings;
}

const forest = (asset: Biome3DAssetType): ModelSlot => ({ kind: 'biome', biome: BiomeType.forest, asset });
const lair = (asset: ZoneAssetType): ModelSlot => ({ kind: 'zone', zone: ZoneType.lair, asset });
const town = (asset: ZoneAssetType): ModelSlot => ({ kind: 'zone', zone: ZoneType.town, asset });

const pickup = (asset: PickupAsset): ModelSlot => ({ kind: 'pickup', asset });

const npc = (asset: NpcId): ModelSlot => ({ kind: 'npc', asset });

const tree: Asset3DSettings = { isStatic: true, scale: 75 };
/** Flower models are 1 unit tall. */
const flower: Asset3DSettings = { isStatic: true, scale: 12, ignoreCollisions: true, isPickable: false, castsShadow: false };
/** Neither characters nor projectiles notice them. */
const loot: Asset3DSettings = { scale: 10, ignoreCollisions: true, isPickable: false };
/** The skeleton and the scale of the player. They get a collider of a fixed size in `NpcView`. */
const villager: Asset3DSettings = { scale: playerScale, ignoreCollisions: true, isPickable: false };
const townCenter: Asset3DSettings = { isStatic: true, colliderSize: 0.9 };

/**
 * Every .glb model of the game, with its visual and physical settings; placement rules are in the gameplay biomes.
 * Register new models here; the order of variants in a slot is part of world generation.
 */
export const modelDefinitions: readonly ModelDefinition[] = [
    { name: 'player', file: 'player.glb', slot: { kind: 'world', asset: 'player' }, settings: { type: 'player', scale: playerScale } },
    { name: 'fence', file: 'fence.glb', slot: { kind: 'world', asset: 'fence' }, settings: { isStatic: true, scale: 22, ignoreCollisions: true, isPickable: false, castsShadow: false } },
    { name: 'rifle', file: 'weapons/rifle.glb', slot: { kind: 'weapon', asset: 'rifle' }, settings: { ignoreCollisions: true, isPickable: false } },
    { name: 'blob', file: 'enemies/blob.glb', slot: { kind: 'enemy', asset: 'blob' }, settings: { scale: 10 } },
    { name: 'hopper', file: 'enemies/hopper.glb', slot: { kind: 'enemy', asset: 'hopper' }, settings: { scale: 10 } },
    { name: 'spitter', file: 'enemies/spitter.glb', slot: { kind: 'enemy', asset: 'spitter' }, settings: { scale: 10 } },
    { name: 'spiker', file: 'enemies/spiker.glb', slot: { kind: 'enemy', asset: 'spiker' }, settings: { scale: 10 } },
    { name: 'lancer', file: 'enemies/lancer.glb', slot: { kind: 'enemy', asset: 'lancer' }, settings: { scale: 10 } },
    { name: 'brute', file: 'enemies/brute.glb', slot: { kind: 'enemy', asset: 'brute' }, settings: { scale: 10 } },
    { name: 'king-blob', file: 'enemies/king-blob.glb', slot: { kind: 'enemy', asset: 'kingBlob' }, settings: { scale: 10 } },
    // In the units of the enemy models: it takes the scale of the elite that wears it.
    { name: 'elite-crown', file: 'enemies/elite-crown.glb', slot: { kind: 'world', asset: 'eliteCrown' }, settings: { ignoreCollisions: true, isPickable: false } },

    { name: 'barnaby', file: 'npcs/mayor.glb', slot: npc('barnaby'), settings: villager },
    { name: 'ozric', file: 'npcs/wizard.glb', slot: npc('ozric'), settings: villager },
    { name: 'berta', file: 'npcs/armorer.glb', slot: npc('berta'), settings: villager },
    { name: 'fred', file: 'npcs/astrologer.glb', slot: npc('fred'), settings: villager },
    { name: 'pip', file: 'npcs/villager-rabbit.glb', slot: npc('pip'), settings: { ...villager, scale: 0.9 * playerScale } },
    { name: 'rusty', file: 'npcs/villager-fox.glb', slot: npc('rusty'), settings: villager },

    { name: 'tree1', file: 'forest/tree1.glb', slot: forest('tree'), settings: tree },
    { name: 'tree2', file: 'forest/tree2.glb', slot: forest('tree'), settings: tree },
    { name: 'rock1', file: 'forest/rock1.glb', slot: forest('rock'), settings: { isStatic: true, scale: 5 } },
    { name: 'rock2', file: 'forest/rock2.glb', slot: forest('rock'), settings: { isStatic: true, scale: 10 } },
    { name: 'rock3', file: 'forest/rock3.glb', slot: forest('rock'), settings: { isStatic: true, scale: 15 } },
    { name: 'flower1', file: 'forest/flower1.glb', slot: forest('flower'), settings: flower },
    { name: 'flower2', file: 'forest/flower2.glb', slot: forest('flower'), settings: flower },

    { name: 'house1', file: 'town/house1.glb', slot: town('house'), settings: { isStatic: true, scale: 80, colliderSize: 0.85 } },
    { name: 'house2', file: 'town/house2.glb', slot: town('house'), settings: { isStatic: true, scale: 80, colliderSize: 0.9 } },
    { name: 'house3', file: 'town/house3.glb', slot: town('house'), settings: { isStatic: true, scale: 60, colliderSize: 0.9 } },
    { name: 'tower', file: 'town/tower.glb', slot: town('tower'), settings: { isStatic: true, scale: 100, colliderSize: 0.8 } },
    { name: 'center1', file: 'town/statue1.glb', slot: town('center'), settings: { ...townCenter, scale: 12 } },
    { name: 'center2', file: 'town/statue2.glb', slot: town('center'), settings: { ...townCenter, scale: 20 } },
    { name: 'bell', file: 'town/bell.glb', slot: town('bell'), settings: { isStatic: true, scale: 10 } },
    { name: 'cauldron', file: 'town/cauldron.glb', slot: town('cauldron'), settings: { isStatic: true, scale: 10 } },
    { name: 'anvil', file: 'town/anvil.glb', slot: town('anvil'), settings: { isStatic: true, scale: 10 } },
    { name: 'telescope', file: 'town/telescope.glb', slot: town('telescope'), settings: { isStatic: true, scale: 10 } },

    { name: 'spikeRock', file: 'lair/spike-rock.glb', slot: lair('spikeRock'), settings: { isStatic: true, scale: 10 } },

    { name: 'crystal', file: 'pickups/crystal.glb', slot: pickup('crystal'), settings: loot },
    { name: 'heart', file: 'pickups/heart.glb', slot: pickup('heart'), settings: loot },
    { name: 'heart-container', file: 'pickups/heart-container.glb', slot: pickup('heartContainer'), settings: loot },
    { name: 'shield', file: 'pickups/shield.glb', slot: pickup('shield'), settings: loot },
    { name: 'chest-wood', file: 'pickups/chest-wood.glb', slot: pickup('chestWood'), settings: loot },
    { name: 'chest-iron', file: 'pickups/chest-iron.glb', slot: pickup('chestIron'), settings: loot },
    { name: 'chest-gold', file: 'pickups/chest-gold.glb', slot: pickup('chestGold'), settings: loot },
];
