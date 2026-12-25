import type { EnemyBehavior } from './enemy-behavior.interface';
import { surround } from './surround';

const preferredDistance = 150;
const shotCount = 10;
const salvoShotCount = 12;
/**
 * Turn from one ring of a salvo to the next, as a part of the gap between two projectiles. At the preferred distance,
 * a player who walks sideways keeps up with the gap, and one who stands still is most often hit.
 */
const salvoTurnRatio = 1 / 5;

/** Directions all around. The shift is a part of the gap between two projectiles. */
function getRing(count: number, shift: number): number[] {
    const gap = Math.PI * 2 / count;
    return Array.from({ length: count }, (_, index) => (index + shift) * gap);
}

/** Single rings and salvos alternate: every other pair of attacks starts half a gap further. */
function getAttackShift(attackCount: number) {
    return Math.floor(attackCount / 2) % 2 / 2;
}

/** Hardly moves, and shoots all around: one ring, then a salvo of rings that turn. */
export const ring: EnemyBehavior = {
    attackKind: 'ring',
    aimLock: Infinity,
    getShots: (_direction, attackCount) => getRing(shotCount, getAttackShift(attackCount)),
    salvo: {
        volleyCount: 4,
        interval: 200,
        getShots: (volley, attackCount) => getRing(salvoShotCount, getAttackShift(attackCount) + volley * salvoTurnRatio),
    },
    getMovement: situation => surround(situation, preferredDistance),
    // It needs neither an aim nor a free line.
    shouldAttack: ({ distance, range }) => distance <= range,
};
