import type { EnemyBehavior } from './enemy-behavior.interface';
import { hasAlignedShot, surround } from './surround';

const preferredDistance = 175;
const spread = Math.PI / 12;

/** Keeps its distance and shoots three projectiles in a fan. */
export const fan: EnemyBehavior = {
    attackKind: 'fan',
    aimLock: 0,
    getShots: direction => [direction - spread, direction, direction + spread],
    getMovement: situation => surround(situation, preferredDistance),
    shouldAttack: hasAlignedShot,
};
