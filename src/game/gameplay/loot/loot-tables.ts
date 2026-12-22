import { Random, type RandomSource } from '../../math/random';
import type { RarityWeights } from '../items/item-draw';
import type { EnemyAsset } from '../world/asset-types.interface';
import type { ChestKind, PickupKind } from './loot.interface';

export const enemyLoot = {
    crystals: { hopper: 1, blob: 1, spitter: 2, spiker: 2, lancer: 2, brute: 5 } satisfies Record<EnemyAsset, number>,
    eliteCrystals: 3,
    halfHeartChance: 0.08,
    heartChance: 0.03,
    /** A servant of the boss drops nothing else. */
    servantHeartChance: 0.15,
    /** Factor on the chances of hearts, when the player has this much health or less. */
    lowHealth: { health: 10, multiplier: 2 },
};

/** Chances of each rarity, by origin of the item. */
export const rarityWeights = {
    iron: { common: 60, rare: 33, epic: 7 },
    gold: { common: 25, rare: 55, epic: 20 },
    armory: { common: 100 },
} satisfies Record<string, RarityWeights>;

/** An iron chest always holds an item after this many iron chests without any, and when it is the first of the run. */
export const maxIronChestsWithoutItem = 2;
/** Items to choose from in a gold chest. */
export const goldItemChoices = 3;

type IronReward = 'item' | 'heart-container' | 'shield-shards' | 'hearts' | 'crystals';

export interface ChestLoot {
    readonly pickups: readonly PickupKind[];
    /** Items to offer, one of them to take; 0 for none. */
    readonly itemCount: number;
}

/** The fewest crystals for an amount. */
export function getCrystals(amount: number): PickupKind[] {
    const crystals: PickupKind[] = [];
    for (const [kind, value] of [['crystal-20', 20], ['crystal-5', 5], ['crystal-1', 1]] as const) {
        for (; amount >= value; amount -= value) {
            crystals.push(kind);
        }
    }
    return crystals;
}

export interface EnemyLootSituation {
    readonly type: EnemyAsset;
    readonly isElite: boolean;
    readonly playerHealth: number;
    /** Factor on the chances of hearts given by the statistics of the player. */
    readonly heartChance: number;
}

export function drawEnemyLoot({ type, isElite, playerHealth, heartChance }: EnemyLootSituation, random: RandomSource): PickupKind[] {
    const loot = getCrystals(enemyLoot.crystals[type] * (isElite ? enemyLoot.eliteCrystals : 1));
    const { lowHealth } = enemyLoot;
    const chance = heartChance * (playerHealth <= lowHealth.health ? lowHealth.multiplier : 1);
    const draw = random();
    if (draw < enemyLoot.heartChance * chance) {
        loot.push('heart');
    }
    else if (draw < (enemyLoot.heartChance + enemyLoot.halfHeartChance) * chance) {
        loot.push('half-heart');
    }
    if (isElite) {
        loot.push(random() < 0.5 ? 'heart' : 'shield-shard');
    }
    return loot;
}

export function drawServantLoot(heartChance: number, random: RandomSource): PickupKind[] {
    return random() < enemyLoot.servantHeartChance * heartChance ? ['heart'] : [];
}

/** Draws what the chests hold, and remembers the iron chests of the run to guarantee their items. */
export class ChestLootTable {
    private hasOpenedIronChest = false;
    private ironChestsWithoutItem = 0;

    constructor(private readonly random: RandomSource) {}

    /** `hasItems` is false when the player already holds every item. */
    draw(chest: ChestKind, hasItems: boolean): ChestLoot {
        switch (chest) {
            case 'wood':
                return this.drawWood();
            case 'iron':
                return this.drawIron(hasItems);
            case 'gold':
                return {
                    pickups: [...this.drawCrystals(25, 40), ...(this.random() < 0.35 ? ['heart-container' as const] : [])],
                    itemCount: goldItemChoices,
                };
            case 'boss':
                return { pickups: getCrystals(150), itemCount: 0 };
        }
    }

    private drawWood(): ChestLoot {
        const crystals = this.drawCrystals(5, 10);
        const bonus = Random.drawWeighted<PickupKind[]>(this.random, [
            { value: ['heart'], weight: 60 },
            { value: ['shield-shard'], weight: 25 },
            { value: getCrystals(15), weight: 15 },
        ]) ?? [];
        return { pickups: [...crystals, ...bonus], itemCount: 0 };
    }

    private drawIron(hasItems: boolean): ChestLoot {
        const crystals = this.drawCrystals(8, 15);
        const isItemDue = !this.hasOpenedIronChest || this.ironChestsWithoutItem >= maxIronChestsWithoutItem;
        this.hasOpenedIronChest = true;
        const drawn = Random.drawWeighted<IronReward>(this.random, [
            { value: 'item', weight: 40 },
            { value: 'heart-container', weight: 20 },
            { value: 'shield-shards', weight: 15 },
            { value: 'hearts', weight: 15 },
            { value: 'crystals', weight: 10 },
        ]);
        const reward = isItemDue ? 'item' : drawn;
        if (reward === 'item' && hasItems) {
            this.ironChestsWithoutItem = 0;
            return { pickups: crystals, itemCount: 1 };
        }
        this.ironChestsWithoutItem++;
        switch (reward) {
            case 'heart-container':
                return { pickups: [...crystals, 'heart-container'], itemCount: 0 };
            case 'shield-shards':
                return { pickups: [...crystals, 'shield-shard', 'shield-shard'], itemCount: 0 };
            case 'hearts':
                return { pickups: [...crystals, 'heart', 'heart'], itemCount: 0 };
            default:
                // Also replaces an item when none is left to give.
                return { pickups: [...crystals, ...this.drawCrystals(20, 30)], itemCount: 0 };
        }
    }

    private drawCrystals(min: number, max: number) {
        return getCrystals(Random.drawInteger(this.random, min, max));
    }
}
