import { Random, type RandomSource } from '../../math/random';
import { itemIds, type ItemId } from '../items/item-definitions';
import { drawItems } from '../items/item-draw';

export const armoryConfig = { itemCount: 3 };

/** What the armorer offers during a run: one of a few items, free. */
export class ArmoryOffer {
    /** Every item, in an order that only depends on the seed: the offer is made of the first ones that can be offered. */
    private readonly order: readonly ItemId[];
    private isTaken = false;

    constructor(random: RandomSource = Random.createSource('armory')) {
        this.order = drawItems(itemIds.length, () => true, random);
    }

    get hasChosen() {
        return this.isTaken;
    }

    /** The items to choose from now: none once one is chosen. */
    getItems(canOffer: (item: ItemId) => boolean): ItemId[] {
        return this.isTaken ? [] : this.order.filter(canOffer).slice(0, armoryConfig.itemCount);
    }

    /** Ends the offer and returns the item, or null when the choice is refused. */
    choose(index: number, canOffer: (item: ItemId) => boolean): ItemId | null {
        const item = this.getItems(canOffer)[index];
        if (item === undefined) {
            return null;
        }
        this.isTaken = true;
        return item;
    }
}
