import type { ItemId } from './item-definitions';

interface ItemOffer {
    items: readonly ItemId[];
    /** Milliseconds before the offer is shown. */
    delay: number;
}

/** Items waiting to be taken: one of each offer, one offer at a time. */
export class ItemOffers {
    private offers: ItemOffer[] = [];

    /** The items to choose from now, or null. */
    get current(): readonly ItemId[] | null {
        const offer = this.offers.at(0);
        return offer && offer.delay <= 0 ? offer.items : null;
    }

    add(items: readonly ItemId[], delay: number) {
        if (items.length > 0) {
            this.offers.push({ items, delay });
        }
    }

    /** The item is in an offer that waits for a choice. */
    has(item: ItemId) {
        return this.offers.some(({ items }) => items.includes(item));
    }

    /** Takes an item obtained elsewhere out of the offers. */
    remove(item: ItemId) {
        this.offers.forEach(offer => offer.items = offer.items.filter(candidate => candidate !== item));
        this.offers = this.offers.filter(({ items }) => items.length > 0);
    }

    update(deltaTime: number) {
        const offer = this.offers.at(0);
        if (offer) {
            offer.delay -= deltaTime;
        }
    }

    /** Ends the current offer and returns the chosen item. An unknown choice leaves the offer open. */
    take(index: number): ItemId | null {
        const item = this.current?.[index];
        if (item === undefined) {
            return null;
        }
        this.offers.shift();
        return item;
    }

    /** Ends the current offer without taking anything: its items are lost. */
    decline() {
        if (this.current) {
            this.offers.shift();
        }
    }

    clear() {
        this.offers = [];
    }
}
