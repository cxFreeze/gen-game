import type { RifleAccessory } from '../characters/character-body.interface';
import type { ItemId } from './item-definitions';

const elementCanisters: Partial<Record<ItemId, RifleAccessory>> = {
    'ember-rounds': 'fire-canister',
    'venom-rounds': 'poison-canister',
    'frost-rounds': 'ice-canister',
};

/** What the items held, in the order they were first obtained, add to the rifle. It only has room for the canister of the newest element. */
export function getRifleAccessories(items: readonly ItemId[]): RifleAccessory[] {
    const accessories: RifleAccessory[] = [];
    if (items.includes('twin-barrel')) {
        accessories.push('second-barrel');
    }
    if (items.includes('long-barrel')) {
        accessories.push('scope');
    }
    const canister = items.flatMap(item => elementCanisters[item] ?? []).at(-1);
    return canister ? [...accessories, canister] : accessories;
}
