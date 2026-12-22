import type { ChestKind, PickupKind } from './loot.interface';

/** Distances are in world units, durations in milliseconds, speeds in world units per second. */
export const lootConfig = {
    crystalValues: { 'crystal-1': 1, 'crystal-5': 5, 'crystal-20': 20 },
    heartHealth: { 'half-heart': 5, heart: 10 },
    shieldShardPoints: 10,
    collectDistance: 20,
    magnet: {
        distance: 60,
        startSpeed: 120,
        /** A crystal that has started to fly always catches the player. */
        acceleration: 900,
    },
    /** A new pickup is thrown this high for this long; it cannot be collected before it lands. */
    toss: { height: 18, duration: 450 },
    /** How far from its origin a pickup lands. */
    enemyScatter: { min: 0, max: 14 },
    chestScatter: { min: 20, max: 36 },
    chest: {
        interactionDistance: 35,
        /** Walking on a chest opens it. */
        touchDistance: 12,
        /** Time before a new chest can be opened. */
        appearanceDuration: 500,
        /** Time to see the content come out before the panel of the item. */
        itemDelay: 700,
    },
};

const pickupKinds: readonly PickupKind[] = ['crystal-1', 'crystal-5', 'crystal-20', 'half-heart', 'heart', 'shield-shard', 'heart-container'];
const chestKinds: readonly ChestKind[] = ['wood', 'iron', 'gold', 'boss'];

export function isPickupKind(kind: string): kind is PickupKind {
    return pickupKinds.some(known => known === kind);
}

export function isChestKind(kind: string): kind is ChestKind {
    return chestKinds.some(known => known === kind);
}
