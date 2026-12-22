import { Random, type RandomSource } from '../../math/random';
import type { ItemId } from '../items/item-definitions';
import { drawItems } from '../items/item-draw';
import { rarityWeights } from '../loot/loot-tables';

export const armoryConfig = { itemCount: 3, price: 30 };

/** What the armorer sells during a run: one of a few common items, always the same for a seed. */
export class ArmoryOffer {
    readonly items: readonly ItemId[];
    private isSold = false;

    constructor(random: RandomSource = Random.createSource('armory')) {
        this.items = drawItems(rarityWeights.armory, armoryConfig.itemCount, () => true, random);
    }

    get hasPurchased() {
        return this.isSold;
    }

    canPurchase(item: ItemId, crystals: number, canHold: (item: ItemId) => boolean): boolean {
        return !this.isSold && crystals >= armoryConfig.price && canHold(item);
    }

    /** Ends the offer and returns the item, or null when the purchase is refused. */
    purchase(index: number, crystals: number, canHold: (item: ItemId) => boolean): ItemId | null {
        const item = this.items[index];
        if (item === undefined || !this.canPurchase(item, crystals, canHold)) {
            return null;
        }
        this.isSold = true;
        return item;
    }
}
