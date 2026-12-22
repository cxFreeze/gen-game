import type { EnemyAsset } from '../world/asset-types.interface';
import type { CharacterStats } from '../characters/character-stats.interface';

export interface EnemyType {
    name: EnemyAsset;
    maxSpawnDistance: number;
    detectionRange: number;
    /** Radius of the circle that projectiles must touch, in world units. */
    hitRadius: number;
    stats: CharacterStats;
}
