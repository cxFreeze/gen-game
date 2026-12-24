import type { StatModifier } from '../player/player-stats.interface';
import { itemDefinitions, type ItemId } from './item-definitions';
import { getRifleAccessories } from './rifle-accessories';

const heartContainerHealth = 10;

/** What the player holds until the end of the run: the items, each of them once, and the heart containers. */
export class Inventory {
    /** In the order they were obtained. */
    private readonly heldItems = new Set<ItemId>();
    private heartContainers = 0;

    /** `onChanged` is called when the modifiers have changed. */
    constructor(private readonly onChanged: () => void) {}

    has(item: ItemId) {
        return this.heldItems.has(item);
    }

    /** Returns false when the item is already held. */
    add(item: ItemId): boolean {
        if (this.has(item)) {
            return false;
        }
        this.heldItems.add(item);
        this.onChanged();
        return true;
    }

    addHeartContainer() {
        this.heartContainers++;
        this.onChanged();
        return heartContainerHealth;
    }

    get items() {
        return [...this.heldItems].map(id => ({ id }));
    }

    get rifleAccessories() {
        return getRifleAccessories([...this.heldItems]);
    }

    get modifiers(): StatModifier[] {
        return [
            { stat: 'health', add: this.heartContainers * heartContainerHealth },
            ...[...this.heldItems].flatMap(item => itemDefinitions[item]),
        ];
    }
}
