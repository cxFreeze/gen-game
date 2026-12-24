import { Random, type RandomSource } from '../../math/random';
import type { ItemId } from '../items/item-definitions';
import { drawItems } from '../items/item-draw';
import { rarityWeights } from '../loot/loot-tables';

export const armoryConfig = { itemCount: 3 };

/** What the armorer offers during a run: one of a few common items, free, always the same for a seed. */
export class ArmoryOffer {
    readonly items: readonly ItemId[];
    private isTaken = false;

    constructor(random: RandomSource = Random.createSource('armory')) {
        this.items = drawItems(rarityWeights.armory, armoryConfig.itemCount, () => true, random);
    }

    get hasChosen() {
        return this.isTaken;
    }

    canChoose(item: ItemId, canHold: (item: ItemId) => boolean): boolean {
        return !this.isTaken && canHold(item);
    }

    /** Ends the offer and returns the item, or null when the choice is refused. */
    choose(index: number, canHold: (item: ItemId) => boolean): ItemId | null {
        const item = this.items[index];
        if (item === undefined || !this.canChoose(item, canHold)) {
            return null;
        }
        this.isTaken = true;
        return item;
    }
}
