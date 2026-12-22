import type { EnemyBehavior } from './enemy-behavior.interface';
import { hasAlignedShot, surround } from './surround';

const approachDistance = 140;

/** Walks up to the player, then charges in a straight line. An obstacle stuns it. */
export const charger: EnemyBehavior = {
    attackKind: 'charge',
    aimLock: 200,
    dash: { distance: 280, speed: 260, obstacleStun: 1500 },
    getMovement: situation => surround(situation, approachDistance),
    shouldAttack: hasAlignedShot,
};
