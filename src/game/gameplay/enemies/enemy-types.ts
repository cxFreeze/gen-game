import type { EnemyType } from './enemy-type.interface';

export class EnemyTypes {

    static readonly blob: EnemyType = {
        name: 'blob',
        maxSpawnDistance: 500,
        detectionRange: 300,
        hitRadius: 9,
        stats: {
            health: 50,
            damage: 5,
            speed: 1,
            fireRate: 0.3,
            projectileSpeed: 6,
            range: 200
        }
    };
}
