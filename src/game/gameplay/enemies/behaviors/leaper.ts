import type { EnemyBehavior } from './enemy-behavior.interface';
import { hasAlignedShot, surround } from './surround';

const approachDistance = 60;

/** Runs at the player, crouches, then leaps in a locked direction. */
export const leaper: EnemyBehavior = {
    attackKind: 'leap',
    aimLock: 150,
    dash: { distance: 110, speed: 280, obstacleStun: 0 },
    getMovement: situation => surround(situation, approachDistance),
    shouldAttack: hasAlignedShot,
};
