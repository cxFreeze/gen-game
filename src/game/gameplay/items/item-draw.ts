import type { RandomSource } from '../../math/random';
import { itemIds, type ItemId } from './item-definitions';

/** Draws different items, each available one with the same chance. Returns fewer when not enough are available. */
export function drawItems(count: number, isAvailable: (item: ItemId) => boolean, random: RandomSource): ItemId[] {
    const candidates = itemIds.filter(isAvailable);
    const drawn: ItemId[] = [];
    while (drawn.length < count && candidates.length > 0) {
        drawn.push(...candidates.splice(Math.floor(random() * candidates.length), 1));
    }
    return drawn;
}
