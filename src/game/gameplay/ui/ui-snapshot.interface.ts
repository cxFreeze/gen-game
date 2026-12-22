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
    readonly shield: number;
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
    readonly type: EnemyAsset;
    readonly x: number;
    readonly y: number;
    readonly health: number;
}

/** State of the session for development tools, in world coordinates on the ground. */
export interface DebugSnapshot {
    readonly player: {
        readonly x: number;
        readonly y: number;
        readonly health: number;
        readonly maxHealth: number;
        readonly isInvincible: boolean;
    };
    readonly enemies: readonly DebugEnemy[];
}
