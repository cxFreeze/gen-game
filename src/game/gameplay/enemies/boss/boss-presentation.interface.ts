import type { Position } from '../../../math/position';
import type { CharacterBody } from '../../characters/character-body.interface';
import type { StatusKind } from '../../combat/status-effects';

export type BossAttackKind = 'ring' | 'fan' | 'slam' | 'spiral' | 'summon' | 'rain';

export interface BossAttackPresentation {
    readonly kind: BossAttackKind;
    /** `announce` warns of the attack, `execute` carries it out and includes the short rest at its end. */
    readonly step: 'announce' | 'execute';
    /** Part of the step already elapsed, from 0 to 1. For a slam, that of the current jump or landing. */
    readonly progress: number;
}

/** A circle on the ground where something is about to fall. */
export interface BossGroundMark {
    readonly position: Position;
    readonly radius: number;
    /** From 0, when it appears, to 1, at the impact. */
    readonly progress: number;
    /** A drop falls there, rather than the boss itself. */
    readonly hasDrop: boolean;
}

/** What the boss looks like on this frame. */
export interface BossPresentation {
    /** `changing` is the stop between two phases. */
    readonly motion: 'asleep' | 'waking' | 'changing' | 'awake';
    /** Part of the `waking` or `changing` time already elapsed, from 0 to 1. */
    readonly motionProgress: number;
    readonly phase: 1 | 2 | 3;
    readonly attack: BossAttackPresentation | null;
    /** Goes up each time projectiles leave the boss. */
    readonly volleyCount: number;
    readonly marks: readonly BossGroundMark[];
    /** The effect that tints the boss, or null. */
    readonly status: StatusKind | null;
}

export interface BossBody extends CharacterBody {
    /** Called once per frame while the boss lives; `showDeath` and `dispose` end every announcement. */
    present(state: BossPresentation): void;
    /** In the air, the body neither stops the player nor hides anything from the enemies. */
    setAirborne(isAirborne: boolean): void;
    /** Something heavy hits the ground there. */
    showSplash(position: Position, radius: number): void;
}

/** The wall of jelly that closes the arena. It only shows: gameplay stops the characters. */
export interface ArenaWallBody {
    /** Falls back into the ground, then disappears by itself. */
    lower(): void;
    dispose(): void;
}
