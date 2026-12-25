import type { Position } from '../../math/position';
/** Physical operations implemented by the rendering adapter. No game rules live here. */
export interface CharacterBody {
    readonly name: string;
    readonly position: Position;
    rotation: number;
    translate(x: number, z: number): void;
    setPosition(position: Position): void;
    hasLineOfSight(target: Position, range: number): boolean;
    /** `isOverTime` is true for the damage of a burn or a poison, as opposed to a hit. */
    showDamage(previousHealth: number, currentHealth: number, maxHealth: number, isOverTime: boolean): void;
    /** Presents death and releases the body when its visual transition finishes. */
    showDeath(): void;
    dispose(): void;
}

/** Something that an item adds to the rifle. */
export type RifleAccessory = 'second-barrel' | 'scope' | 'fire-canister' | 'poison-canister' | 'ice-canister';

/** What the player looks like on this frame. Directions are world angles, in radians. */
export interface PlayerPresentation {
    readonly hasMoved: boolean;
    /** Null when the player does not walk. */
    readonly movementDirection: number | null;
    /** World units per second, slower while the trigger is held. */
    readonly movementSpeed: number;
    readonly isRolling: boolean;
    /** Seconds. */
    readonly rollDuration: number;
    readonly aimDirection: number;
    /** The torso and the rifle face the aim: the trigger is held, or was a moment ago. */
    readonly isAiming: boolean;
    readonly range: number;
    /** The trigger is held, even when no shot can leave. */
    readonly isFiring: boolean;
    /** A shot left on this frame. */
    readonly hasFired: boolean;
    /** Milliseconds left of the protection that follows a hit; 0 when there is none. */
    readonly hitProtection: number;
    readonly rifleAccessories: readonly RifleAccessory[];
}

export interface PlayerBody extends CharacterBody {
    /** While true, moves ignore the enemies but still stop against the scenery. */
    setPassingThroughEnemies(isPassing: boolean): void;
    isOverlappingEnemy(): boolean;
    present(state: PlayerPresentation): void;
}
