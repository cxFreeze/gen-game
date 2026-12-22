import { distanceToSegment } from '../../math/geometry';
import type { Position } from '../../math/position';

/**
 * Tells whether a round projectile that moved from `start` to `end` touched a round target.
 * The whole step is tested, so a fast projectile cannot jump over its target. Heights are ignored.
 */
export function hasHitTarget(start: Position, end: Position, radius: number, target: Position, targetRadius: number): boolean {
    const distance = distanceToSegment({ x: target.x, y: target.z }, { x: start.x, y: start.z }, { x: end.x, y: end.z });
    return distance <= radius + targetRadius;
}
