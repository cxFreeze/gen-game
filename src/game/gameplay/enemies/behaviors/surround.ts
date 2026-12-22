import { MathUtils } from '../../../math/math';
import type { CombatSituation, MovementOrder } from './enemy-behavior.interface';

/** Largest angle covered at once around the player, so that the path goes around it and not through it. */
const maxStep = Math.PI * 2 / 9;
const sidestepAngle = Math.PI / 3;
const arrivalDistance = 6;

/** Goes to the enemy's own place around the player, at the given distance from it. */
export function surround(situation: CombatSituation, distance: number, angle = situation.surroundAngle): MovementOrder {
    const { position, target, targetDirection, hasClearShot } = situation;
    // Something stands in the way at shooting distance: walk around it.
    if (!hasClearShot && situation.distance <= situation.range) {
        return { direction: targetDirection + situation.side * sidestepAngle };
    }
    const currentAngle = targetDirection + Math.PI;
    const step = Math.max(-maxStep, Math.min(maxStep, MathUtils.angleDifference(currentAngle, angle)));
    const x = target.x + Math.sin(currentAngle + step) * distance - position.x;
    const z = target.z + Math.cos(currentAngle + step) * distance - position.z;
    if (Math.hypot(x, z) <= arrivalDistance) {
        return { direction: null, facing: targetDirection };
    }
    const direction = Math.atan2(x, z);
    return situation.distance <= situation.range ? { direction, facing: targetDirection } : { direction };
}

/** In range, aligned, and with a free line to the player. */
export function hasAlignedShot({ distance, range, hasClearShot, isFacingTarget }: CombatSituation): boolean {
    return distance <= range && hasClearShot && isFacingTarget;
}
