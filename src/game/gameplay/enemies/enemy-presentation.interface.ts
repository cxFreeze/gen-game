import type { CharacterBody } from '../characters/character-body.interface';
import type { StatusKind } from '../combat/status-effects';
import type { EnemyAsset } from '../world/asset-types.interface';

/** What an enemy looks like for its whole life; given once, when its body is created. */
export interface EnemyAppearance {
    readonly type: EnemyAsset;
    /** Elites are drawn bigger. */
    readonly isElite: boolean;
    /** Size of the model, 1 for a normal enemy. */
    readonly scale: number;
    /** Radius of the collider, in world units, `scale` included. */
    readonly radius: number;
}

/** A `salvo` is several rings in a row. */
export type EnemyAttackKind = 'shot' | 'leap' | 'fan' | 'ring' | 'salvo' | 'snipe' | 'charge';

export interface EnemyAttackPresentation {
    readonly kind: EnemyAttackKind;
    /** `windup` announces the attack, `strike` carries it out, `recover` is the rest that follows. */
    readonly phase: 'windup' | 'strike' | 'recover';
    /** Part of the phase already elapsed, from 0 to 1. */
    readonly progress: number;
    /** World angle of the attack, in radians: 0 is +z, a quarter turn +x. Meaningless for a ring and a salvo. */
    readonly direction: number;
    /** The direction no longer follows the player: the attack will go exactly there. */
    readonly isDirectionLocked: boolean;
    /** Reach of the attack from the center of the enemy, in world units: length of a dash, or range of the shots. */
    readonly length: number;
    /** Volleys of this attack already sent; more than 1 for a salvo only. */
    readonly volleyCount: number;
    /** Part of the wait for the next volley already elapsed, from 0 to 1; 0 when none is left. */
    readonly nextVolleyProgress: number;
}

/** What an enemy looks like on this frame. */
export interface EnemyPresentation {
    /** `alert` is the start before a fight; `stunned` follows a charge into an obstacle. */
    readonly motion: 'idle' | 'moving' | 'alert' | 'stunned';
    /** Part of the `alert` or `stunned` time already elapsed, from 0 to 1; 0 for the other motions. */
    readonly motionProgress: number;
    /** Walking speed asked for on this frame, in world units per second; 0 unless `moving`. */
    readonly movementSpeed: number;
    /** Attack in progress, or null between two attacks and while stunned. */
    readonly attack: EnemyAttackPresentation | null;
    /** The effect that tints the enemy, or null. */
    readonly status: StatusKind | null;
}

export interface EnemyBody extends CharacterBody {
    /** Called once per frame while the enemy lives; `showDeath` and `dispose` end every announcement. */
    present(state: EnemyPresentation): void;
    /** The enemy is back home with all its health: nothing is left to show of its wounds. */
    showRecovery(): void;
}
