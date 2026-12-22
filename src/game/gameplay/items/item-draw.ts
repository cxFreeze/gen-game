import { Random, type RandomSource } from '../../math/random';
import { itemDefinitions, itemIds, type ItemId, type ItemRarity } from './item-definitions';

export type RarityWeights = Readonly<Partial<Record<ItemRarity, number>>>;

const rarities: readonly ItemRarity[] = ['common', 'rare', 'epic'];

/** Draws different items: a rarity first, then one of its available items. Returns fewer when not enough are available. */
export function drawItems(weights: RarityWeights, count: number, isAvailable: (item: ItemId) => boolean, random: RandomSource): ItemId[] {
    const drawn: ItemId[] = [];
    while (drawn.length < count) {
        const candidates = itemIds.filter(item => !drawn.includes(item) && isAvailable(item));
        const getItems = (rarity: ItemRarity) => candidates.filter(item => itemDefinitions[item].rarity === rarity);
        const items = Random.drawWeighted(random, rarities.map(rarity => {
            const value = getItems(rarity);
            return { value, weight: value.length > 0 ? weights[rarity] ?? 0 : 0 };
        }));
        if (!items) {
            break;
        }
        drawn.push(items[Math.floor(random() * items.length)]);
    }
    return drawn;
}
