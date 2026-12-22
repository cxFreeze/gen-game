import { Player, type PlayerCommands } from './player/player';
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
import { Inventory } from './items/inventory';
import { isItemId, itemDefinitions, type ItemId } from './items/item-definitions';
import { drawItems } from './items/item-draw';
import { ItemOffers } from './items/item-offers';
import { LootSystem } from './loot/loot-system';
import { rarityWeights } from './loot/loot-tables';
import { isChestKind, isPickupKind } from './loot/loot-config';
import { createPlayerProfile } from './progression/player-profile';
import type { PlayerProfile } from './progression/player-profile.interface';
import type { DebugPlaceTarget, GameCommand } from './ui/ui-command.interface';
import type { StatModifier } from './player/player-stats.interface';
import type { DebugSnapshot, GameEvent, UiInteraction, UiSnapshot } from './ui/ui-snapshot.interface';
import type { GameView } from './game-view.interface';

// The runtime only knows this module, so it relays the data shared with the interface.
export { createPlayerProfile };
export type { PlayerProfile };
export type { UiCommand } from './ui/ui-command.interface';
export type { DebugSnapshot, GameEvent, HudItem, HudSnapshot, OfferedItem, RunState, UiInteraction, UiSnapshot } from './ui/ui-snapshot.interface';

/** The roll gauge is published in steps rather than on every frame. */
const rollChargeSteps = 20;

/** The debug snapshot lists the pickups within this distance of the player. */
const debugPickupDistance = 500;

export class Game {
    readonly player;
    private readonly enemies;
    private readonly projectiles;
    private readonly encounters;
    private readonly world;
    private readonly loot;
    private readonly inventory = new Inventory(() => this.applyModifiers());
    private readonly offers = new ItemOffers();
    private readonly debugRandom = Random.createSource('debug-items');
    private debugModifiers: readonly StatModifier[] = [];
    private readonly spawn = new WorldState();
    private readonly events: GameEvent[] = [];
    private gameTime = Date.now();

    constructor(view: GameView, private profile: PlayerProfile) {
        const layout = new WorldLayout();
        this.projectiles = new ProjectileSystem(view, () => this.gameTime);
        const playerBody = view.createPlayer({ x: this.spawn.playerInitX, y: 0, z: this.spawn.playerInitY });
        this.player = new Player(playerBody, this.projectiles);
        this.enemies = new EnemySystem(this.player, this.projectiles, view);
        this.encounters = new EncounterSystem(layout.places, this.enemies,
            place => {
                this.events.push({ type: 'place-cleared', place: place.kind, x: place.x, y: place.y });
                this.loot.placeChest(place);
            });
        this.loot = new LootSystem(view, this.player, this.inventory, (x, y) => layout.getChunk(x, y), () => this.encounters.getPlaces(), {
            addCrystals: amount => this.addCrystals(amount),
            offerItems: (items, delay) => this.offers.add(items, delay),
            onEvent: event => this.events.push(event),
        });
        this.enemies.onEnemyDeath(death => this.loot.onEnemyDeath(death));
        this.world = new World(layout, view, this.enemies, this.encounters, this.loot);
        this.world.update(this.player.position, 0);
    }

    update(commands: PlayerCommands, deltaTime: number) {
        this.gameTime += deltaTime;
        this.player.update(commands, deltaTime);
        this.projectiles.update(this.player, this.enemies, deltaTime);
        this.enemies.updateEnemies(deltaTime);
        this.world.update(this.player.position, deltaTime);
        this.loot.update(commands.interactPressed, deltaTime);
        this.offers.update(deltaTime);
        if (this.player.isDead) {
            this.offers.clear();
        }
        return { playerPosition: this.player.position };
    }

    send(command: GameCommand) {
        switch (command.type) {
            case 'takeItem':
                this.giveItem(this.offers.take(command.index));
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
            case 'debugClearSave':
                this.profile = createPlayerProfile();
                break;
        }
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

    private applyModifiers() {
        this.player.setStatModifiers([...this.inventory.modifiers, ...this.debugModifiers]);
    }

    private getInteraction(): UiInteraction | null {
        const items = this.player.isDead ? null : this.offers.current;
        return items && {
            kind: 'item',
            items: items.map(id => {
                const { rarity, maxCount } = itemDefinitions[id];
                return { id, rarity, count: this.inventory.getCount(id), maxCount };
            }),
        };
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
                boss: null,
                prompt: this.loot.canOpenChest ? 'open' : null,
            },
            runState: { status: this.player.isDead ? 'dead' : 'playing' },
            interaction: this.getInteraction(),
            profile: this.profile,
        };
    }

    /** Returns the events since the last call; each one is delivered once. */
    takeEvents(): GameEvent[] {
        return this.events.splice(0);
    }

    getDebugSnapshot(): DebugSnapshot {
        return {
            player: {
                ...this.player.getDebugState(),
                region: getRegion(this.player.position.x),
                stats: this.getDebugStats(),
                projectiles: { player: this.projectiles.countByFaction('player'), enemy: this.projectiles.countByFaction('enemy') },
            },
            crystals: this.profile.crystals,
            items: this.inventory.items,
            pickups: this.loot.getDebugPickups(debugPickupDistance),
            chests: this.loot.getDebugChests(),
            enemies: this.enemies.getDebugEnemies(),
            places: this.encounters.getPlaces().map(({ kind, x, y, region, status, remainingEnemies }) => ({ kind, x, y, region, status, remainingEnemies })),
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
        this.loot.dispose();
        this.encounters.dispose();
        this.projectiles.dispose();
        this.enemies.dispose();
        this.player.dispose();
    }
}
