import type { EnemyAsset } from '../world/asset-types.interface';
import type { CharacterStats } from '../characters/character-stats.interface';

export type EnemyBehaviorKind = 'shooter' | 'leaper' | 'fan' | 'ring' | 'sniper' | 'charger';

export interface EnemyType {
    readonly name: EnemyAsset;
    readonly behavior: EnemyBehaviorKind;
    /** Radius of the body, for projectiles, contacts and collisions, in world units. */
    readonly hitRadius: number;
    /** Farthest from its spawn point an enemy walks out of combat. */
    readonly wanderRadius: number;
    readonly detectionRange: number;
    /** Milliseconds of announcement before each attack. */
    readonly windup: number;
    /** Milliseconds without moving after each attack. */
    readonly recovery: number;
    /** `range` is the distance at which attacks start; `fireRate` gives the time between two attacks. */
    readonly stats: Readonly<CharacterStats>;
}
