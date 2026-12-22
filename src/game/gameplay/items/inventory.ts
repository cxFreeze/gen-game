import type { StatModifier } from '../player/player-stats.interface';
import { itemDefinitions, type ItemId } from './item-definitions';
import { getRifleAccessories } from './rifle-accessories';

const heartContainerHealth = 10;

/** What the player holds until the end of the run: the items and the heart containers. */
export class Inventory {
    /** In the order they were first obtained. */
    private readonly counts = new Map<ItemId, number>();
    private heartContainers = 0;

    /** `onChanged` is called when the modifiers have changed. */
    constructor(private readonly onChanged: () => void) {}

    getCount(item: ItemId) {
        return this.counts.get(item) ?? 0;
    }

    canAdd(item: ItemId) {
        return this.getCount(item) < itemDefinitions[item].maxCount;
    }

    /** Returns false when every copy is already held. */
    add(item: ItemId): boolean {
        if (!this.canAdd(item)) {
            return false;
        }
        this.counts.set(item, this.getCount(item) + 1);
        this.onChanged();
        return true;
    }

    addHeartContainer() {
        this.heartContainers++;
        this.onChanged();
        return heartContainerHealth;
    }

    get items() {
        return [...this.counts].map(([id, count]) => ({ id, count, rarity: itemDefinitions[id].rarity }));
    }

    get rifleAccessories() {
        return getRifleAccessories([...this.counts.keys()]);
    }

    get modifiers(): StatModifier[] {
        const modifiers: StatModifier[] = [{ stat: 'health', add: this.heartContainers * heartContainerHealth }];
        for (const [id, count] of this.counts) {
            for (let copy = 0; copy < count; copy++) {
                modifiers.push(...itemDefinitions[id].modifiers);
            }
        }
        return modifiers;
    }
}
