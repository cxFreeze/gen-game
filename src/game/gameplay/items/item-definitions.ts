import type { StatModifier } from '../player/player-stats.interface';

export type ItemId =
    | 'heavy-slugs' | 'oiled-bolt' | 'long-barrel' | 'hollow-points' | 'light-stock' | 'lucky-clover'
    | 'twin-barrel' | 'piercing-rounds' | 'ember-rounds' | 'venom-rounds' | 'frost-rounds' | 'ricochet' | 'swivel-harness' | 'first-aid-kit'
    | 'explosive-tips' | 'homing-feathers' | 'reinforced-plate' | 'overclock';

const degrees = Math.PI / 180;

/** Powerful items: what each one does. They are unique, only bring gains, and last for the run. */
export const itemDefinitions: Readonly<Record<ItemId, readonly StatModifier[]>> = {
    'heavy-slugs': [{ stat: 'damage', add: 4 }],
    'oiled-bolt': [{ stat: 'fireRate', multiply: 1.25 }],
    'long-barrel': [{ stat: 'range', multiply: 1.25 }, { stat: 'projectileSpeed', multiply: 1.2 }],
    'hollow-points': [{ stat: 'criticalChance', add: 0.2 }],
    // The roll recharges 15% faster.
    'light-stock': [{ stat: 'speed', multiply: 1.1 }, { stat: 'rollCooldown', multiply: 1 / 1.15 }],
    'lucky-clover': [{ stat: 'crystalGain', add: 0.25 }, { stat: 'heartChance', multiply: 1.5 }],
    'twin-barrel': [{ stat: 'projectileCount', add: 1 }],
    'piercing-rounds': [{ stat: 'piercing', add: 2 }],
    'ember-rounds': [{ stat: 'burn', add: 1 }],
    'venom-rounds': [{ stat: 'poison', add: 1 }],
    'frost-rounds': [{ stat: 'frost', add: 1 }],
    'ricochet': [{ stat: 'ricochets', add: 1 }],
    'swivel-harness': [{ stat: 'firingSpeed', add: 0.3 }],
    'first-aid-kit': [{ stat: 'recoveryChance', add: 0.05 }],
    'explosive-tips': [{ stat: 'explosionDamage', add: 0.5 }],
    'homing-feathers': [{ stat: 'homing', add: 60 * degrees }],
    'reinforced-plate': [{ stat: 'shieldCapacity', add: 10 }],
    'overclock': [{ stat: 'doubleShotChance', add: 0.2 }],
};

export function isItemId(id: string): id is ItemId {
    return Object.hasOwn(itemDefinitions, id);
}

export const itemIds = Object.keys(itemDefinitions).filter(isItemId);
