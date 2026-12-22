import type { EnemyBehavior } from './enemy-behavior.interface';
import { surround } from './surround';

const preferredDistance = 150;
const shotCount = 10;
const shotAngle = Math.PI * 2 / shotCount;

/** Hardly moves, and shoots all around. Each ring fills the gaps of the previous one. */
export const ring: EnemyBehavior = {
    attackKind: 'ring',
    aimLock: Infinity,
    getShots: (_direction, attackCount) => {
        const offset = attackCount % 2 * shotAngle / 2;
        return Array.from({ length: shotCount }, (_, index) => offset + index * shotAngle);
    },
    getMovement: situation => surround(situation, preferredDistance),
    // It needs neither an aim nor a free line.
    shouldAttack: ({ distance, range }) => distance <= range,
};
