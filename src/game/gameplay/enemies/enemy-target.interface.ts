import type { Position } from '../../math/position';

/** What an enemy knows of the player, and can do to it. */
export interface EnemyTarget {
    readonly position: Position;
    readonly isDead: boolean;
    /** Protected by a roll or a recent hit. */
    readonly isInvulnerable: boolean;
    /** During a roll: bodies do not block each other. */
    readonly isPassingThroughEnemies: boolean;
    takeDamage(damage: number): void;
}
