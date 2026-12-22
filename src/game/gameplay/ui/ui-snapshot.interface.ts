import type { Faction } from '../combat/faction.interface';
import type { EnemyAttackPhase } from '../enemies/enemy-attack';
import type { EnemyState } from '../enemies/enemy-brain';
import type { PlayerProfile } from '../progression/player-profile.interface';
import type { EnemyAsset } from '../world/asset-types.interface';

/** An item carried during the run. */
export interface HudItem {
    readonly id: string;
    readonly count: number;
}

export interface HudBoss {
    readonly id: string;
    /** Remaining health, from 0 to 1. */
    readonly healthRatio: number;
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
    readonly boss: HudBoss | null;
    /** What the interaction key would do here. */
    readonly prompt: 'talk' | 'open' | null;
}

export interface RunState {
    readonly status: 'playing' | 'dead' | 'victory';
}

/** A panel the game asks the interface to open. */
export interface UiInteraction {
    readonly kind: 'dialogue' | 'shop' | 'item';
}

/** Something that happened once, as opposed to a lasting state. */
export interface GameEvent {
    readonly type: 'item-obtained' | 'place-cleared' | 'chest-opened' | 'boss-defeated';
}

/** Everything the interface shows, as plain data. */
export interface UiSnapshot {
    readonly hud: HudSnapshot;
    readonly runState: RunState;
    readonly interaction: UiInteraction | null;
    readonly profile: PlayerProfile;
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
    /** The aim is inside the firing arc and the player is not rolling. Ignores the firing cooldown. */
    readonly canFire: boolean;
    /** The cooldown is in milliseconds. */
    readonly roll: { readonly isRolling: boolean, readonly cooldownRemaining: number };
    readonly shield: { readonly points: number, readonly capacity: number };
}

/** State of the session for development tools, in world coordinates on the ground. */
export interface DebugSnapshot {
    readonly player: DebugPlayer & {
        /** Projectiles in flight, by side. */
        readonly projectiles: Readonly<Record<Faction, number>>;
    };
    readonly enemies: readonly DebugEnemy[];
}
