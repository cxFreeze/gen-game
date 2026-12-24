import type { Faction } from '../combat/faction.interface';
import type { BossPhase } from '../enemies/boss/boss-config';
import type { BossAttackKind } from '../enemies/boss/boss-presentation.interface';
import type { EnemyAttackPhase } from '../enemies/enemy-attack';
import type { EnemyState } from '../enemies/enemy-brain';
import type { ItemId } from '../items/item-definitions';
import type { ChestKind, PickupKind } from '../loot/loot.interface';
import type { DialogueId } from '../npcs/dialogues';
import type { NpcId, NpcService } from '../npcs/npc.interface';
import type { PlayerStats } from '../player/player-stats.interface';
import type { PlayerProfile } from '../progression/player-profile.interface';
import type { UpgradeState } from '../progression/upgrade-definitions';
import type { EnemyAsset } from '../world/asset-types.interface';
import type { PlaceKind, PlaceStatus } from '../world/place.interface';
import type { Region } from '../world/regions';

/** An item, carried or offered. */
export interface HudItem {
    readonly id: ItemId;
}

export interface HudBoss {
    readonly id: 'king-blob';
    /** Remaining health, from 0 to 1. */
    readonly healthRatio: number;
    /** The phases of the fight change at these ratios. */
    readonly phaseThresholds: readonly number[];
}

/** Final statistics of the player, upgrades and items included. The maximum health is beside the health. */
export interface HudStats {
    readonly damage: number;
    /** Shots per second. */
    readonly fireRate: number;
    /** World units per second, without the slowdown of the shots. */
    readonly speed: number;
    /** World units. */
    readonly range: number;
    /** From 0 to 1. */
    readonly criticalChance: number;
    /** Shield points that come back by themselves. */
    readonly shieldCapacity: number;
}

/** Identifiers only: the interface chooses and translates the text. */
export interface HudSnapshot {
    readonly health: number;
    readonly maxHealth: number;
    /** Shield points, which absorb damage before health. */
    readonly shield: number;
    /** From 0, during a roll, to 1 when the next one is ready. */
    readonly rollCharge: number;
    readonly crystals: number;
    readonly items: readonly HudItem[];
    readonly stats: HudStats;
    readonly boss: HudBoss | null;
    /** What the interaction key would do here. */
    readonly prompt: 'talk' | 'open' | null;
}

/** What happened since the start of the run. */
export interface RunStats {
    /** The day of the run: the profile goes to the next one as soon as the run ends. */
    readonly day: number;
    /** Milliseconds of play, without the loading and the pauses. */
    readonly duration: number;
    readonly enemiesDefeated: number;
    readonly placesCleared: number;
    readonly crystalsEarned: number;
}

export interface RunSummary extends RunStats {
    /** A victory faster than all those before it, or the first one. The best time itself is in the profile. */
    readonly isNewRecord: boolean;
    /** Carried at the end of the run. */
    readonly items: readonly HudItem[];
}

export interface RunSnapshot {
    /** An abandoned run counts as a death. */
    readonly status: 'playing' | 'dead' | 'victory';
    /** Null while playing. */
    readonly summary: RunSummary | null;
}

/** A panel the game asks the interface to open. */
export type UiInteraction =
    | DialogueInteraction
    | UpgradeShopInteraction
    | ArmoryInteraction
    /** One of these items to take, with `takeItem`. The simulation is paused meanwhile. */
    | { readonly kind: 'item', readonly items: readonly HudItem[] };

/** What an NPC says: its pages belong to the interface. The simulation keeps running. */
export interface DialogueInteraction {
    readonly kind: 'dialogue';
    readonly npc: NpcId;
    readonly dialogue: DialogueId;
    /** Values used by the texts. */
    readonly params: { readonly day: number };
    /** What opens after the last page, or null. */
    readonly service: NpcService | null;
}

export interface UpgradeShopInteraction {
    readonly kind: 'shop';
    readonly npc: NpcId;
    readonly service: 'upgrades';
    readonly upgrades: readonly UpgradeState[];
}

export interface ArmoryInteraction {
    readonly kind: 'shop';
    readonly npc: NpcId;
    readonly service: 'armory';
    /** One to take, free, with `chooseArmoryItem`. */
    readonly items: readonly HudItem[];
}

/** Something that happened once, as opposed to a lasting state. */
export type GameEvent =
    | { readonly type: 'boss-defeated' }
    | { readonly type: 'item-obtained', readonly item: ItemId }
    | { readonly type: 'chest-opened', readonly chest: ChestKind }
    /** The last enemy of a place has died. The position is the center of the place. */
    | { readonly type: 'place-cleared', readonly place: PlaceKind, readonly x: number, readonly y: number };

/** Everything the interface shows, as plain data. */
export interface UiSnapshot {
    readonly hud: HudSnapshot;
    readonly runState: RunSnapshot;
    readonly interaction: UiInteraction | null;
    readonly profile: PlayerProfile;
}

export interface DebugPlace {
    readonly kind: PlaceKind;
    readonly x: number;
    readonly y: number;
    readonly region: Region;
    readonly status: PlaceStatus;
    readonly remainingEnemies: number;
}

export interface DebugEnemy {
    /** Unique during the session. */
    readonly id: string;
    readonly type: EnemyAsset;
    readonly isElite: boolean;
    readonly state: EnemyState;
    /** Part of the current attack, or null between two attacks. */
    readonly attackPhase: EnemyAttackPhase | null;
    readonly health: number;
    readonly maxHealth: number;
    readonly x: number;
    readonly y: number;
    readonly spawnX: number;
    readonly spawnY: number;
    /** Charges of burn and poison, and state of the cold. */
    readonly effects: { readonly burn: number, readonly poison: number, readonly isChilled: boolean, readonly isFrozen: boolean };
}

export interface DebugBossAttack {
    readonly kind: BossAttackKind;
    readonly step: 'announce' | 'execute';
}

/** The boss of the lair. Before its chunk loads, and asleep, it has all its health. */
export interface DebugBoss {
    readonly state: 'asleep' | 'fighting' | 'dead';
    readonly phase: BossPhase;
    readonly health: number;
    readonly maxHealth: number;
    /** Null between two attacks. */
    readonly attack: DebugBossAttack | null;
    readonly isEnraged: boolean;
    /** In the air, it cannot be hit. */
    readonly isAirborne: boolean;
    /** Milliseconds since the start of the fight. */
    readonly fightTime: number;
    readonly servantCount: number;
    readonly x: number;
    readonly y: number;
    readonly effects: DebugEnemy['effects'];
}

export interface DebugPickup {
    readonly kind: PickupKind;
    readonly x: number;
    readonly y: number;
}

export interface DebugChest {
    readonly kind: ChestKind;
    readonly x: number;
    readonly y: number;
    readonly isOpen: boolean;
    /** Closed, in a loaded chunk. */
    readonly isVisible: boolean;
}

export interface DebugNpc {
    readonly id: NpcId;
    readonly x: number;
    readonly y: number;
    /** From the player. */
    readonly distance: number;
    readonly isFacingPlayer: boolean;
}

/** Angles are in radians: 0 is the top of the screen (+y), and a quarter turn is the left (+x). */
export interface DebugPlayer {
    readonly x: number;
    readonly y: number;
    readonly health: number;
    readonly maxHealth: number;
    /** Debug protection. */
    readonly isInvincible: boolean;
    /** Protected by a roll or by a recent hit. */
    readonly isInvulnerable: boolean;
    readonly bodyDirection: number;
    readonly aimDirection: number;
    /** Alive and not rolling. Ignores the firing cooldown. */
    readonly canFire: boolean;
    /** The cooldown is in milliseconds. */
    readonly roll: { readonly isRolling: boolean, readonly cooldownRemaining: number };
    readonly shield: { readonly points: number, readonly capacity: number };
}

/** State of the session for development tools, in world coordinates on the ground. */
export interface DebugSnapshot {
    readonly player: DebugPlayer & {
        readonly region: Region;
        /** Projectiles in flight, by side. */
        readonly projectiles: Readonly<Record<Faction, number>>;
        /** Final statistics: speeds in world units per second, angles in degrees, durations in milliseconds. */
        readonly stats: Readonly<PlayerStats>;
    };
    readonly profile: PlayerProfile;
    /** Follows the run while it is played. */
    readonly run: RunStats;
    readonly crystals: number;
    readonly items: readonly HudItem[];
    /** Pickups around the player. */
    readonly pickups: readonly DebugPickup[];
    /** Every chest that has appeared since the start of the run. */
    readonly chests: readonly DebugChest[];
    readonly enemies: readonly DebugEnemy[];
    readonly boss: DebugBoss;
    readonly places: readonly DebugPlace[];
    readonly npcs: readonly DebugNpc[];
    readonly interaction: UiInteraction | null;
    readonly upgrades: readonly UpgradeState[];
    /** The items the armorer would offer now: none once one is chosen. */
    readonly armory: { readonly items: readonly ItemId[], readonly hasChosen: boolean };
    readonly hasSeenIntro: boolean;
}
