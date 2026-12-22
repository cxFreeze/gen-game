import type { StatModifier } from '../player/player-stats.interface';

export type ItemRarity = 'common' | 'rare' | 'epic';

export type ItemId =
    | 'heavy-slugs' | 'oiled-bolt' | 'long-barrel' | 'hollow-points' | 'light-stock' | 'lucky-clover'
    | 'twin-barrel' | 'piercing-rounds' | 'ember-rounds' | 'venom-rounds' | 'frost-rounds' | 'ricochet' | 'swivel-harness' | 'vampire-beak'
    | 'explosive-tips' | 'homing-feathers' | 'aegis-core' | 'overclock';

export interface ItemDefinition {
    readonly rarity: ItemRarity;
    /** Copies that can be held during a run. */
    readonly maxCount: number;
    /** What each copy does. */
    readonly modifiers: readonly StatModifier[];
}

const degrees = Math.PI / 180;

/** Powerful items: they last for the run. */
export const itemDefinitions: Readonly<Record<ItemId, ItemDefinition>> = {
    'heavy-slugs': { rarity: 'common', maxCount: 5, modifiers: [{ stat: 'damage', add: 3 }] },
    'oiled-bolt': { rarity: 'common', maxCount: 5, modifiers: [{ stat: 'fireRate', multiply: 1.2 }] },
    'long-barrel': { rarity: 'common', maxCount: 3, modifiers: [{ stat: 'range', multiply: 1.25 }, { stat: 'projectileSpeed', multiply: 1.2 }] },
    'hollow-points': { rarity: 'common', maxCount: 4, modifiers: [{ stat: 'criticalChance', add: 0.12 }] },
    'light-stock': { rarity: 'common', maxCount: 3, modifiers: [{ stat: 'speed', multiply: 1.08 }, { stat: 'rollCooldown', multiply: 0.88 }] },
    'lucky-clover': { rarity: 'common', maxCount: 3, modifiers: [{ stat: 'crystalGain', add: 0.25 }, { stat: 'heartChance', multiply: 1.5 }] },
    'twin-barrel': { rarity: 'rare', maxCount: 3, modifiers: [{ stat: 'projectileCount', add: 1 }] },
    'piercing-rounds': { rarity: 'rare', maxCount: 3, modifiers: [{ stat: 'piercing', add: 1 }] },
    'ember-rounds': { rarity: 'rare', maxCount: 3, modifiers: [{ stat: 'burn', add: 1 }] },
    'venom-rounds': { rarity: 'rare', maxCount: 3, modifiers: [{ stat: 'poison', add: 1 }] },
    'frost-rounds': { rarity: 'rare', maxCount: 2, modifiers: [{ stat: 'frost', add: 1 }] },
    'ricochet': { rarity: 'rare', maxCount: 2, modifiers: [{ stat: 'ricochets', add: 1 }] },
    'swivel-harness': { rarity: 'rare', maxCount: 2, modifiers: [{ stat: 'fireArc', add: 40 * degrees }] },
    'vampire-beak': { rarity: 'rare', maxCount: 2, modifiers: [{ stat: 'lifeSteal', add: 5 }] },
    'explosive-tips': { rarity: 'epic', maxCount: 2, modifiers: [{ stat: 'explosionDamage', add: 0.5 }] },
    'homing-feathers': { rarity: 'epic', maxCount: 2, modifiers: [{ stat: 'homing', add: 60 * degrees }] },
    'aegis-core': { rarity: 'epic', maxCount: 3, modifiers: [{ stat: 'shieldCapacity', add: 10 }] },
    'overclock': { rarity: 'epic', maxCount: 2, modifiers: [{ stat: 'fireRate', multiply: 1.5 }, { stat: 'damage', multiply: 0.85 }] },
};

export function isItemId(id: string): id is ItemId {
    return Object.hasOwn(itemDefinitions, id);
}

export const itemIds = Object.keys(itemDefinitions).filter(isItemId);
