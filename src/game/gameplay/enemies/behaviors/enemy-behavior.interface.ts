import type { Position } from '../../../math/position';
import type { EnemyAttackKind } from '../enemy-presentation.interface';

/** State of a fight, seen by one enemy. Directions are world angles, in radians. */
export interface CombatSituation {
    readonly position: Position;
    readonly target: Position;
    readonly distance: number;
    /** From the enemy to the player. */
    readonly targetDirection: number;
    readonly isFacingTarget: boolean;
    /** Neither the scenery nor an ally stands between the enemy and the player. */
    readonly hasClearShot: boolean;
    /** Distance at which the attacks of the type start. */
    readonly range: number;
    /** Where to stand around the player, as the angle from the player to the enemy. */
    readonly surroundAngle: number;
    /** Side on which this enemy goes around things. */
    readonly side: 1 | -1;
    /** Attacks launched since the enemy appeared. */
    readonly attackCount: number;
}

export interface MovementOrder {
    /** World angle of the movement, or null to stand still. */
    readonly direction: number | null;
    /** Where to look, when it is not where the enemy goes. */
    readonly facing?: number;
}

/** A straight rush that hurts by contact. */
export interface EnemyDash {
    readonly distance: number;
    /** World units per second. */
    readonly speed: number;
    /** Milliseconds of stun after running into an obstacle; 0 to simply stop. */
    readonly obstacleStun: number;
}

/** Successive volleys of one attack. The enemy stands still from the first to the last. */
export interface EnemySalvo {
    readonly volleyCount: number;
    /** Milliseconds between two volleys. */
    readonly interval: number;
    /** Directions of the projectiles of one volley, from 0. */
    getShots(volley: number, attackCount: number): number[];
}

/** What makes an enemy type different in a fight. The sequence of an attack is in `EnemyAttack`. */
export interface EnemyBehavior {
    readonly attackKind: EnemyAttackKind;
    /** Milliseconds before the strike at which the attack direction stops following the player. */
    readonly aimLock: number;
    /** An attack is either a dash or the shots of `getShots`. */
    readonly dash?: EnemyDash;
    /** Directions of the projectiles of one attack. */
    getShots?(direction: number, attackCount: number): number[];
    /** Replaces the shots of `getShots` in one attack out of two, from the second attack of a fight. */
    readonly salvo?: EnemySalvo;
    /** Movement between two attacks. */
    getMovement(situation: CombatSituation): MovementOrder;
    shouldAttack(situation: CombatSituation): boolean;
}
