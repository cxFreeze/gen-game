import { distance2D, type Point2D } from '../../math/geometry';
import { worldConfig } from './world-config';

const { hub, lair } = worldConfig;

/** No enemy comes closer than this to the hub center. Inside, the player is safe and enemies give up. */
const enemyLimitRadius = hub.radius + hub.enemyMargin;

/** Whether a forest enemy may appear at this ground position: away from the village and from the lair. */
export function isEnemySpawnAllowed(point: Point2D): boolean {
    return distance2D(point, hub) >= hub.safeRadius && distance2D(point, lair) > lair.safeRadius;
}

/** Inside the area that enemies never enter. */
export function isInSafeZone(point: Point2D): boolean {
    return distance2D(point, hub) < enemyLimitRadius;
}

/** Whether an enemy may move from one position to another: never into the safe zone, but always out of it. */
export function isEnemyMoveAllowed(from: Point2D, to: Point2D): boolean {
    return !isInSafeZone(to) || distance2D(to, hub) > distance2D(from, hub);
}

/** Close enough to the safe zone that a step toward the village would enter it. */
export function isAtSafeZoneLimit(point: Point2D): boolean {
    return distance2D(point, hub) < enemyLimitRadius + hub.enemyLimitTolerance;
}

/** Inside the village itself, where enemy projectiles vanish. */
export function isInVillage(point: Point2D): boolean {
    return distance2D(point, hub) < hub.radius;
}
