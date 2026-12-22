import { MathUtils } from '../../math/math';
import type { Position } from '../../math/position';
import { enemyConfig } from './enemy-config';

/** A push on the ground; its length is 1 when two bodies touch, 0 when they are far enough. */
export interface SeparationPush {
    readonly x: number;
    readonly z: number;
}

const surroundPasses = 4;

/** For each body, how much its neighbors push it away. */
export function getSeparationPushes(bodies: readonly { readonly position: Position, readonly hitRadius: number }[]): SeparationPush[] {
    const { margin } = enemyConfig.separation;
    const pushes = bodies.map(() => ({ x: 0, z: 0 }));
    for (let first = 0; first < bodies.length; first++) {
        for (let second = first + 1; second < bodies.length; second++) {
            const a = bodies[first];
            const b = bodies[second];
            const x = a.position.x - b.position.x;
            const z = a.position.z - b.position.z;
            const distance = Math.hypot(x, z);
            const gap = distance - a.hitRadius - b.hitRadius;
            if (gap >= margin) {
                continue;
            }
            const strength = Math.min(2, (margin - gap) / margin);
            // Two bodies at the very same place still need a way out.
            const directionX = distance > 0 ? x / distance : Math.sin(first + second);
            const directionZ = distance > 0 ? z / distance : Math.cos(first + second);
            pushes[first].x += directionX * strength;
            pushes[first].z += directionZ * strength;
            pushes[second].x -= directionX * strength;
            pushes[second].z -= directionZ * strength;
        }
    }
    return pushes;
}

/**
 * Spreads attackers around the player: takes the angle where each one stands, and returns the angle where it should go,
 * so that neighbors end up at least `surroundGap` apart, or evenly spread when there are too many.
 */
export function getSurroundAngles(angles: readonly number[]): number[] {
    const count = angles.length;
    const sorted = angles.map((angle, index) => ({ index, angle: MathUtils.normalizeAngle(angle) })).sort((a, b) => a.angle - b.angle);
    const gap = Math.min(enemyConfig.surroundGap, Math.PI * 2 / count);
    for (let pass = 0; pass < surroundPasses && count > 1; pass++) {
        for (let index = 0; index < count; index++) {
            const current = sorted[index];
            const next = sorted[(index + 1) % count];
            const turn = index === count - 1 ? Math.PI * 2 : 0;
            const missing = gap - (next.angle + turn - current.angle);
            if (missing > 0) {
                current.angle -= missing / 2;
                next.angle += missing / 2;
            }
        }
    }
    const result = [...angles];
    for (const { index, angle } of sorted) {
        result[index] = angle;
    }
    return result;
}
