import type { EnemyBehavior } from './enemy-behavior.interface';
import { hasAlignedShot, surround } from './surround';

const rangeRatio = 0.7;
const strafeAngle = 0.15;

/** Comes to 70% of its range, circles sideways, and shoots straight. It changes side after each shot. */
export const shooter: EnemyBehavior = {
    attackKind: 'shot',
    aimLock: 0,
    getShots: direction => [direction],
    getMovement: situation => {
        const side = situation.attackCount % 2 === 0 ? situation.side : -situation.side;
        return surround(situation, situation.range * rangeRatio, situation.surroundAngle + side * strafeAngle);
    },
    shouldAttack: hasAlignedShot,
};
