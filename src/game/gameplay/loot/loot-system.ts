import { distance2D, type Point2D } from '../../math/geometry';
import { Random, type RandomSource } from '../../math/random';
import type { EnemyDeath } from '../enemies/enemy-system';
import type { GameView } from '../game-view.interface';
import type { Inventory } from '../items/inventory';
import { itemIds, type ItemId } from '../items/item-definitions';
import { drawItems } from '../items/item-draw';
import { playerConfig } from '../player/player-config';
import type { Player } from '../player/player';
import type { DebugChest, GameEvent } from '../ui/ui-snapshot.interface';
import type { PlaceState } from '../world/place.interface';
import type { ChunkListener } from '../world/world';
import { Chest } from './chest';
import { lootConfig } from './loot-config';
import type { ChestKind, PickupKind } from './loot.interface';
import { ChestLootTable, drawEnemyLoot, drawServantLoot, rarityWeights } from './loot-tables';
import { isCrystal } from './pickup';
import { PickupSystem } from './pickup-system';

/** What the loot changes outside of itself. */
export interface LootListener {
    addCrystals(amount: number): void;
    /** Offers items, one of them to take, after a delay. */
    offerItems(items: readonly ItemId[], delay: number): void;
    onEvent(event: GameEvent): void;
}

/** What is left by the enemies and held by the chests, and how the player gets it. */
export class LootSystem implements ChunkListener {
    private readonly pickups: PickupSystem;
    private readonly chestLoot: ChestLootTable;
    /** By place, or by command for the debug ones. */
    private readonly chests = new Map<string, Chest>();
    private readonly loadedChunks = new Set<string>();
    /** Parts of a crystal earned by the bonuses, until they make a whole one. */
    private crystalFraction = 0;
    private lifeStealKills = 0;
    private promptedChest: Chest | null = null;

    constructor(
        private readonly view: GameView,
        private readonly player: Player,
        private readonly inventory: Inventory,
        private readonly getChunk: (x: number, y: number) => string,
        private readonly getPlaces: () => readonly PlaceState[],
        private readonly listener: LootListener,
        private readonly random: RandomSource = Random.createSource('loot'),
    ) {
        this.pickups = new PickupSystem(view, getChunk, kind => this.collect(kind), random);
        this.chestLoot = new ChestLootTable(random);
    }

    /** The interaction key would open a chest. */
    get canOpenChest() {
        return this.promptedChest !== null;
    }

    update(isInteracting: boolean, deltaTime: number) {
        const player = this.player.isDead ? null : this.getPlayerPosition();
        this.pickups.update(player, deltaTime);
        this.chests.forEach(chest => chest.update(deltaTime));
        const chest = player && this.findClosestChest(player);
        const distance = player && chest ? distance2D(player, chest) : Infinity;
        const { touchDistance, interactionDistance } = lootConfig.chest;
        this.promptedChest = distance <= interactionDistance ? chest : null;
        if (this.promptedChest && (isInteracting || distance <= touchDistance)) {
            this.openChest(this.promptedChest);
        }
    }

    onChunkLoaded(chunk: string) {
        this.loadedChunks.add(chunk);
        const place = this.getPlaces().find(candidate => candidate.chunk === chunk);
        if (place) {
            this.placeChest(place);
        }
        for (const chest of this.chests.values()) {
            if (chest.chunk === chunk) {
                this.showChest(chest);
            }
        }
    }

    onChunkUnloaded(chunk: string) {
        this.loadedChunks.delete(chunk);
        this.pickups.unloadChunk(chunk);
        for (const chest of this.chests.values()) {
            if (chest.chunk === chunk) {
                chest.hide();
            }
        }
    }

    /** Puts the chest that a place deserves on its reward spot, once. */
    placeChest({ kind, chunk, status, rewardPosition }: PlaceState) {
        const chestKind = this.getPlaceChest(kind, status);
        if (chestKind && rewardPosition && !this.chests.has(chunk)) {
            this.addChest(chunk, chestKind, chunk, rewardPosition);
        }
    }

    private getPlaceChest(kind: PlaceState['kind'], status: PlaceState['status']): ChestKind | null {
        if (kind === 'hamlet' && status === 'peaceful') {
            return 'wood';
        }
        if (status !== 'cleared') {
            return null;
        }
        if (kind === 'lair') {
            return 'boss';
        }
        return kind === 'town' ? 'gold' : 'iron';
    }

    private addChest(id: string, kind: ChestKind, chunk: string, { x, y }: Point2D) {
        const chest = new Chest(kind, chunk, x, y);
        this.chests.set(id, chest);
        if (this.loadedChunks.has(chunk)) {
            this.showChest(chest);
        }
    }

    private showChest(chest: Chest) {
        const { kind, x, y } = chest;
        chest.show(() => this.view.createChest(`chest-${kind}-${x}-${y}`, kind, { x, y: 0, z: y }));
    }

    private findClosestChest(position: Point2D): Chest | null {
        return [...this.chests.values()].filter(chest => chest.canOpen)
            .sort((first, second) => distance2D(first, position) - distance2D(second, position))[0] ?? null;
    }

    private openChest(chest: Chest) {
        if (!chest.open()) {
            return;
        }
        this.promptedChest = null;
        const isAvailable = (item: ItemId) => this.inventory.canAdd(item);
        const { pickups, itemCount } = this.chestLoot.draw(chest.kind, itemIds.some(isAvailable));
        // With all its hearts, the player has no use for a container.
        const isBossChest = chest.kind === 'boss';
        if (isBossChest) {
            // The run is about to end: nothing must be lost with the crystals still on their way.
            this.addCrystals(pickups.filter(isCrystal).reduce((total, kind) => total + lootConfig.crystalValues[kind], 0));
        }
        this.pickups.scatter(pickups.flatMap(kind => kind === 'heart-container' && this.hasAllHearts ? ['heart', 'heart'] : [kind]),
            chest, lootConfig.chestScatter, isBossChest);
        if (itemCount > 0) {
            const weights = chest.kind === 'gold' ? rarityWeights.gold : rarityWeights.iron;
            this.listener.offerItems(drawItems(weights, itemCount, isAvailable, this.random), lootConfig.chest.itemDelay);
        }
        this.listener.onEvent({ type: 'chest-opened', chest: chest.kind });
    }

    onEnemyDeath({ type, isElite, isServant, position }: EnemyDeath) {
        const { heartChance, lifeSteal } = this.player.stats;
        const loot = isServant ? drawServantLoot(heartChance, this.random) : drawEnemyLoot({ type, isElite, playerHealth: this.player.health, heartChance }, this.random);
        this.pickups.scatter(loot, { x: position.x, y: position.z }, lootConfig.enemyScatter);
        if (lifeSteal > 0 && ++this.lifeStealKills >= playerConfig.lifeStealInterval) {
            this.lifeStealKills = 0;
            this.player.heal(lifeSteal);
        }
    }

    private get hasAllHearts() {
        return this.player.maxHealth >= playerConfig.limits.maxHealth;
    }

    /** Returns false to leave the pickup on the ground: hearts wait until they are useful. */
    private collect(kind: PickupKind): boolean {
        if (isCrystal(kind)) {
            this.addCrystals(lootConfig.crystalValues[kind]);
            return true;
        }
        switch (kind) {
            case 'shield-shard':
                this.player.addTemporaryShield(lootConfig.shieldShardPoints);
                return true;
            case 'heart-container':
                if (this.hasAllHearts) {
                    return this.healWith(2 * lootConfig.heartHealth.heart);
                }
                this.player.heal(this.inventory.addHeartContainer());
                return true;
            default:
                return this.healWith(lootConfig.heartHealth[kind]);
        }
    }

    /** With the bonuses of the player. */
    private addCrystals(value: number) {
        this.crystalFraction += value * this.player.stats.crystalGain;
        const amount = Math.floor(this.crystalFraction);
        this.crystalFraction -= amount;
        this.listener.addCrystals(amount);
    }

    private healWith(health: number): boolean {
        if (this.player.health >= this.player.maxHealth) {
            return false;
        }
        this.player.heal(health);
        return true;
    }

    private getPlayerPosition(): Point2D {
        const { x, z } = this.player.position;
        return { x, y: z };
    }

    spawnDebugPickup(kind: PickupKind, position: Point2D) {
        this.pickups.add(kind, position);
    }

    spawnDebugChest(kind: ChestKind, position: Point2D) {
        this.addChest(`debug-${this.chests.size}`, kind, this.getChunk(position.x, position.y), position);
    }

    /** Whatever the distance, among the chests on the ground. */
    openClosestChest() {
        const chest = this.findClosestChest(this.getPlayerPosition());
        if (chest) {
            this.openChest(chest);
        }
    }

    getDebugPickups(maxDistance: number) {
        const player = this.getPlayerPosition();
        return this.pickups.getDebugPickups().filter(pickup => distance2D(pickup, player) <= maxDistance);
    }

    getDebugChests(): DebugChest[] {
        return [...this.chests.values()].map(({ kind, x, y, isOpen, isVisible }) => ({ kind, x, y, isOpen, isVisible }));
    }

    dispose() {
        this.pickups.dispose();
        this.chests.forEach(chest => chest.hide());
        this.chests.clear();
    }
}
