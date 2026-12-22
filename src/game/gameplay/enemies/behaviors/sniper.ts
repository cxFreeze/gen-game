import type { EnemyBehavior } from './enemy-behavior.interface';
import { hasAlignedShot, surround } from './surround';

const preferredDistance = 320;
const fleeDistance = 180;

/** Stays far, backs away from the player, and shoots a very fast projectile after a long aim. */
export const sniper: EnemyBehavior = {
    attackKind: 'snipe',
    aimLock: 200,
    getShots: direction => [direction],
    getMovement: situation => situation.distance < fleeDistance
        ? { direction: situation.targetDirection + Math.PI, facing: situation.targetDirection }
        : surround(situation, preferredDistance),
    shouldAttack: hasAlignedShot,
};
