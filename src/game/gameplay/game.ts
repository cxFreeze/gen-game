import { Player, type PlayerCommands } from './player/player';
import { BossFight } from './enemies/boss/boss-fight';
import { bossConfig } from './enemies/boss/boss-config';
import { isBossAttackKind } from './enemies/boss/boss-patterns';
import { EnemySystem } from './enemies/enemy-system';
import { ProjectileSystem } from './projectiles/projectile-system';
import { WorldState } from './world/world-state';
import { WorldLayout } from './world/world-layout';
import { World } from './world/world';
import { EncounterSystem } from './world/encounter-system';
import type { PlaceState } from './world/place.interface';
import { getRegion } from './world/regions';
import { distance2D, type Point2D } from '../math/geometry';
import { Random } from '../math/random';
import { RunState } from './run/run-state';
import { Inventory } from './items/inventory';
import { isItemId, itemDefinitions, type ItemId } from './items/item-definitions';
import { drawItems } from './items/item-draw';
import { ItemOffers } from './items/item-offers';
import { LootSystem } from './loot/loot-system';
import { rarityWeights } from './loot/loot-tables';
import { isChestKind, isPickupKind } from './loot/loot-config';
import { NpcSystem } from './npcs/npc-system';
import { ArmoryOffer, armoryConfig } from './progression/armory-offer';
import { createPlayerProfile } from './progression/player-profile';
import type { PlayerProfile } from './progression/player-profile.interface';
import { getUpgradeModifiers, getUpgradeState, isUpgradeId, purchaseUpgrade, setUpgradeLevel, upgradeIds } from './progression/upgrade-definitions';
import type { DebugPlaceTarget, GameCommand } from './ui/ui-command.interface';
import type { StatModifier } from './player/player-stats.interface';
import type { DebugSnapshot, GameEvent, RunSnapshot, UiInteraction, UiSnapshot } from './ui/ui-snapshot.interface';
import type { Impact } from './combat/impact.interface';
import type { GameView } from './game-view.interface';

// The runtime only knows this module, so it relays the data shared with the interface.
export { createPlayerProfile };
export type { PlayerProfile };
export type { UiCommand } from './ui/ui-command.interface';
export type {
    ArmoryInteraction, DebugSnapshot, DialogueInteraction, GameEvent, HudItem, HudSnapshot, OfferedItem, RunSnapshot, UiInteraction, UiSnapshot, UpgradeShopInteraction,
} from './ui/ui-snapshot.interface';

/** The roll gauge is published in steps rather than on every frame. */
const rollChargeSteps = 20;

/** The debug snapshot lists the pickups within this distance of the player. */
const debugPickupDistance = 500;

/** Time between the opening of the chest of the boss and the end of the run: its crystals fly to the player meanwhile. */
const victoryDelay = 2000;
/** Time between the death of the player and the end of the run: its cloud fades meanwhile. */
const deathDelay = 1200;

export class Game {
    readonly player;
    private readonly enemies;
    private readonly projectiles;
    private readonly encounters;
    private readonly bossFight;
    private readonly world;
    private readonly loot;
    private readonly npcs;
    private readonly armory = new ArmoryOffer();
    private readonly inventory = new Inventory(() => this.applyModifiers());
    private readonly offers = new ItemOffers();
    private readonly debugRandom = Random.createSource('debug-items');
    private debugModifiers: readonly StatModifier[] = [];
    private readonly spawn = new WorldState();
    private readonly events: GameEvent[] = [];
    /** Since the last update. */
    private readonly impacts: Impact[] = [];
    private gameTime = Date.now();
    private readonly run: RunState;

    constructor(view: GameView, private profile: PlayerProfile) {
        this.run = new RunState(profile.day);
        const layout = new WorldLayout();
        this.projectiles = new ProjectileSystem(view, () => this.gameTime, () => this.impacts.push('explosion'));
        const playerBody = view.createPlayer({ x: this.spawn.playerInitX, y: 0, z: this.spawn.playerInitY });
        this.player = new Player(playerBody, this.projectiles);
        this.player.onHit = () => this.impacts.push('player-hit');
        this.enemies = new EnemySystem(this.player, this.projectiles, view, () => this.impacts.push('charge'));
        this.encounters = new EncounterSystem(layout.places, this.enemies,
            place => {
                this.run.recordPlaceCleared();
                this.events.push({ type: 'place-cleared', place: place.kind, x: place.x, y: place.y });
                this.loot.placeChest(place);
            });
        this.loot = new LootSystem(view, this.player, this.inventory, (x, y) => layout.getChunk(x, y), () => this.encounters.getPlaces(), {
            addCrystals: amount => {
                this.run.recordCrystals(amount);
                this.addCrystals(amount);
            },
            offerItems: (items, delay) => this.offers.add(items, delay),
            onEvent: event => {
                this.events.push(event);
                // Only the chest that the boss leaves counts, not one from a command.
                if (event.type === 'chest-opened' && event.chest === 'boss' && this.bossFight.isDefeated) {
                    this.endRun('victory', victoryDelay);
                }
            },
        });
        this.bossFight = new BossFight(view, this.player, this.enemies, this.projectiles, () => {
            this.run.recordEnemyDefeated();
            this.events.push({ type: 'boss-defeated' });
            this.encounters.clearLair();
        }, () => this.impacts.push('slam'));
        this.enemies.onEnemyDeath(death => {
            this.run.recordEnemyDefeated();
            this.loot.onEnemyDeath(death);
        });
        this.world = new World(layout, view, this.enemies, this.encounters, {
            onChunkLoaded: chunk => {
                this.loot.onChunkLoaded(chunk);
                this.bossFight.onChunkLoaded(chunk);
            },
            onChunkUnloaded: chunk => {
                this.loot.onChunkUnloaded(chunk);
                this.bossFight.onChunkUnloaded(chunk);
            },
        });
        this.world.update(this.player.position, 0);
        this.npcs = new NpcSystem(view, {
            getProfile: () => this.profile,
            hasArmoryOffer: () => !this.armory.hasPurchased,
            onIntroSeen: () => this.profile = { ...this.profile, hasSeenIntro: true },
        });
        this.applyModifiers();
        // The run starts with every heart, including those of the upgrades.
        this.player.heal(this.player.maxHealth);
    }

    /** To call once the world is on screen. */
    onLoaded() {
        this.run.start();
        this.npcs.scheduleIntro();
    }

    update(commands: PlayerCommands, deltaTime: number) {
        this.gameTime += deltaTime;
        this.run.update(deltaTime);
        this.player.update(commands, deltaTime);
        this.projectiles.update(this.player, this.enemies, deltaTime);
        this.enemies.updateEnemies(deltaTime);
        this.bossFight.update(deltaTime);
        this.world.update(this.player.position, deltaTime);
        const { x, z } = this.player.position;
        const canOpenChest = !this.npcs.canTalk && !this.npcs.conversation;
        this.npcs.update(this.player.isDead ? null : { x, y: z }, commands.interactPressed, deltaTime);
        this.loot.update(commands.interactPressed && canOpenChest, deltaTime);
        this.offers.update(deltaTime);
        if (this.player.isDead) {
            this.offers.clear();
            this.endRun('dead', deathDelay);
        }
        return { playerPosition: this.player.position, impacts: this.impacts.splice(0) };
    }

    send(command: GameCommand) {
        switch (command.type) {
            case 'takeItem':
                this.giveItem(this.offers.take(command.index));
                break;
            case 'continueInteraction':
                this.npcs.continue();
                break;
            case 'endInteraction':
                this.npcs.end();
                break;
            case 'purchaseUpgrade':
                // Browser scripts can send anything.
                this.setUpgrades(isUpgradeId(command.id) ? purchaseUpgrade(this.profile, command.id) : null);
                break;
            case 'purchaseArmoryItem':
                this.purchaseArmoryItem(command.index);
                break;
            case 'abandonRun':
                this.endRun('dead', 0);
                break;
            case 'debugSetInvincible':
                this.player.isInvincible = command.isInvincible;
                break;
            case 'debugTeleport':
                this.player.teleport(command.x, command.y);
                break;
            case 'debugTeleportToPlace':
                this.teleportToPlace(command.place);
                break;
            case 'debugReturnToVillage':
                this.player.teleport(this.spawn.playerInitX, this.spawn.playerInitY);
                break;
            case 'debugDamagePlayer':
                this.player.takeDamage(command.damage);
                break;
            case 'debugHealPlayer':
                this.player.heal(command.health);
                break;
            case 'debugAddShield':
                this.player.addTemporaryShield(command.points);
                break;
            case 'debugSetShieldCapacity':
                this.debugModifiers = [{ stat: 'shieldCapacity', add: command.points > 0 ? command.points : 0 }];
                this.applyModifiers();
                break;
            case 'debugSpawnEnemy':
                this.enemies.spawnDebugEnemy(command.enemy, command.isElite ?? false, { x: command.x, y: 0, z: command.y });
                break;
            case 'debugSpawnEnemyNearPlayer': {
                const { x, y } = this.getPositionNearPlayer(command.distance, command.direction);
                this.enemies.spawnDebugEnemy(command.enemy, command.isElite ?? false, { x, y: 0, z: y });
                break;
            }
            case 'debugKillEnemies':
                this.enemies.killEnemiesAround(this.player.position, command.radius);
                break;
            case 'debugRemoveEnemies':
                this.enemies.removeEnemies();
                break;
            case 'debugGiveItem':
                // Browser scripts can send anything.
                this.giveItem(isItemId(command.item) ? command.item : null);
                break;
            case 'debugGiveRandomItem': {
                const [item = null] = drawItems(rarityWeights.gold, 1, id => this.inventory.canAdd(id), this.debugRandom);
                this.giveItem(item);
                break;
            }
            case 'debugAddCrystals':
                this.addCrystals(command.amount);
                break;
            case 'debugSpawnPickup':
                if (isPickupKind(command.pickup)) {
                    this.loot.spawnDebugPickup(command.pickup, this.getPositionNearPlayer(command.distance ?? 80, command.direction));
                }
                break;
            case 'debugSpawnChest':
                if (isChestKind(command.chest)) {
                    this.loot.spawnDebugChest(command.chest, this.getPositionNearPlayer(command.distance ?? 50, command.direction));
                }
                break;
            case 'debugOpenChest':
                this.loot.openClosestChest();
                break;
            case 'debugTeleportToNpc': {
                const spot = this.npcs.getSpotInFrontOf(command.npc);
                if (spot) {
                    this.player.teleport(spot.x, spot.y);
                }
                break;
            }
            case 'debugResetIntro':
                this.profile = { ...this.profile, hasSeenIntro: false };
                break;
            case 'debugSetUpgradeLevel':
                if (isUpgradeId(command.upgrade) && Number.isSafeInteger(command.level)) {
                    this.setUpgrades(setUpgradeLevel(this.profile, command.upgrade, command.level));
                }
                break;
            case 'debugClearSave':
                this.setUpgrades(createPlayerProfile());
                break;
            case 'debugKillPlayer':
                this.player.die();
                break;
            case 'debugWinRun':
                this.endRun('victory', victoryDelay);
                break;
            case 'debugSetDay':
                if (Number.isSafeInteger(command.day) && command.day >= 1) {
                    this.profile = { ...this.profile, day: command.day };
                }
                break;
            case 'debugStartBossFight':
                this.bossFight.start();
                break;
            case 'debugSetBossHealth':
                this.bossFight.setHealth(command.health ?? (command.ratio ?? NaN) * bossConfig.health);
                break;
            case 'debugForceBossAttack':
                if (isBossAttackKind(command.attack)) {
                    this.bossFight.forceNextAttack(command.attack);
                }
                break;
            case 'debugKillBoss':
                this.bossFight.kill();
                break;
            case 'debugAdvanceBossFight':
                this.bossFight.advance(command.duration);
                break;
        }
    }

    /** The next day is saved at once; the end is announced after the delay. A run only ends once. */
    private endRun(outcome: 'dead' | 'victory', delay: number) {
        this.profile = this.run.end(outcome, delay, this.profile);
    }

    private getRunSnapshot(): RunSnapshot {
        const { status } = this.run;
        return { status, summary: status === 'playing' ? null : { ...this.run.getStats(), isNewRecord: this.run.isNewRecord, items: this.inventory.items } };
    }

    private getPositionNearPlayer(distance: number, direction = 0): Point2D {
        const { x, z } = this.player.position;
        const offset = Number.isFinite(distance) && Number.isFinite(direction) ? distance : 0;
        const angle = offset === 0 ? 0 : direction;
        return { x: x + Math.sin(angle) * offset, y: z + Math.cos(angle) * offset };
    }

    private giveItem(item: ItemId | null) {
        if (item && this.inventory.add(item)) {
            this.events.push({ type: 'item-obtained', item });
        }
    }

    private addCrystals(amount: number) {
        if (Number.isSafeInteger(amount) && amount > 0) {
            this.profile = { ...this.profile, crystals: this.profile.crystals + amount };
        }
    }

    /** Replaces the profile and applies its upgrades at once. Null changes nothing. */
    private setUpgrades(profile: PlayerProfile | null) {
        if (!profile) {
            return;
        }
        const { maxHealth } = this.player;
        this.profile = profile;
        this.applyModifiers();
        // A new half heart comes full.
        this.player.heal(this.player.maxHealth - maxHealth);
    }

    private purchaseArmoryItem(index: number) {
        const item = this.armory.purchase(index, this.profile.crystals, id => this.inventory.canAdd(id));
        if (item) {
            this.profile = { ...this.profile, crystals: this.profile.crystals - armoryConfig.price };
            this.giveItem(item);
            this.npcs.onArmorySold();
        }
    }

    private applyModifiers() {
        this.player.setStatModifiers([...getUpgradeModifiers(this.profile), ...this.inventory.modifiers, ...this.debugModifiers]);
        this.player.rifleAccessories = this.inventory.rifleAccessories;
    }

    private getInteraction(): UiInteraction | null {
        const items = this.player.isDead ? null : this.offers.current;
        if (!items) {
            return this.getConversation();
        }
        return {
            kind: 'item',
            items: items.map(id => {
                const { rarity, maxCount } = itemDefinitions[id];
                return { id, rarity, count: this.inventory.getCount(id), maxCount };
            }),
        };
    }

    private getConversation(): UiInteraction | null {
        const { conversation } = this.npcs;
        if (!conversation) {
            return null;
        }
        const { npc, dialogue, followUp, service, isServiceOpen } = conversation;
        if (!isServiceOpen || !service) {
            return { kind: 'dialogue', npc, dialogue, followUp, params: { day: this.profile.day }, service };
        }
        if (service === 'upgrades') {
            return { kind: 'shop', npc, service, upgrades: this.getUpgradeStates() };
        }
        return {
            kind: 'shop',
            npc,
            service,
            price: armoryConfig.price,
            items: this.armory.items.map(id => ({
                id,
                rarity: itemDefinitions[id].rarity,
                canPurchase: this.armory.canPurchase(id, this.profile.crystals, item => this.inventory.canAdd(item)),
            })),
        };
    }

    private getUpgradeStates() {
        return upgradeIds.map(id => getUpgradeState(this.profile, id));
    }

    /** To the edge of the closest place of a kind; places already cleared come last. */
    private teleportToPlace(target: DebugPlaceTarget) {
        const { x, z } = this.player.position;
        const isTarget = ({ kind, isPeaceful }: PlaceState) => {
            switch (target) {
                case 'occupiedHamlet':
                    return kind === 'hamlet' && !isPeaceful;
                case 'peacefulHamlet':
                    return kind === 'hamlet' && isPeaceful;
                default:
                    return kind === target;
            }
        };
        const [closest] = this.encounters.getPlaces().filter(isTarget).sort((first, second) =>
            Number(first.status === 'cleared') - Number(second.status === 'cleared')
            || distance2D(first, { x, y: z }) - distance2D(second, { x, y: z }));
        if (closest) {
            const edge = this.world.findPlaceEdge(closest);
            this.player.teleport(edge.x, edge.y);
        }
    }

    getUiSnapshot(): UiSnapshot {
        return {
            hud: {
                health: this.player.health,
                maxHealth: this.player.maxHealth,
                shield: this.player.shieldPoints,
                rollCharge: Math.floor(this.player.rollCharge * rollChargeSteps) / rollChargeSteps,
                crystals: this.profile.crystals,
                items: this.inventory.items,
                boss: this.bossFight.getHud(),
                prompt: this.getPrompt(),
                isControlsHintVisible: !this.player.hasUsedControls,
            },
            runState: this.getRunSnapshot(),
            interaction: this.getInteraction(),
            profile: this.profile,
        };
    }

    private getPrompt() {
        if (this.npcs.canTalk) {
            return 'talk';
        }
        return this.loot.canOpenChest && !this.npcs.conversation ? 'open' : null;
    }

    /** Returns the events since the last call; each one is delivered once. */
    takeEvents(): GameEvent[] {
        return this.events.splice(0);
    }

    getDebugSnapshot(): DebugSnapshot {
        const { x, z } = this.player.position;
        return {
            player: {
                ...this.player.getDebugState(),
                region: getRegion(this.player.position.x),
                stats: this.getDebugStats(),
                projectiles: { player: this.projectiles.countByFaction('player'), enemy: this.projectiles.countByFaction('enemy') },
            },
            profile: this.profile,
            run: this.run.getStats(),
            isControlsHintVisible: !this.player.hasUsedControls,
            crystals: this.profile.crystals,
            items: this.inventory.items,
            pickups: this.loot.getDebugPickups(debugPickupDistance),
            chests: this.loot.getDebugChests(),
            enemies: this.enemies.getDebugEnemies(),
            boss: this.bossFight.getDebugState(),
            places: this.encounters.getPlaces().map(({ kind, x, y, region, status, remainingEnemies }) => ({ kind, x, y, region, status, remainingEnemies })),
            npcs: this.npcs.getDebugNpcs({ x, y: z }),
            interaction: this.getInteraction(),
            upgrades: this.getUpgradeStates(),
            armory: { items: this.armory.items, price: armoryConfig.price, hasPurchased: this.armory.hasPurchased },
            hasSeenIntro: this.profile.hasSeenIntro,
        };
    }

    private getDebugStats() {
        const { stats } = this.player;
        const degrees = 180 / Math.PI;
        return {
            ...stats,
            speed: stats.speed * 30,
            projectileSpeed: stats.projectileSpeed * 30,
            fireArc: stats.fireArc * degrees,
            homing: stats.homing * degrees,
        };
    }

    dispose() {
        this.world.dispose();
        this.npcs.dispose();
        this.loot.dispose();
        this.encounters.dispose();
        this.bossFight.dispose();
        this.projectiles.dispose();
        this.enemies.dispose();
        this.player.dispose();
    }
}
