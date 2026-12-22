import { MathUtils } from '../../math/math';

/** Compares the aim with the firing arc, centered on the body and extending `arc` radians on each side. */
export function getArcAim(bodyDirection: number, aimDirection: number, arc: number) {
    const offset = MathUtils.angleDifference(bodyDirection, aimDirection);
    const isInArc = Math.abs(offset) <= arc;
    return {
        isInArc,
        /** The aim, or the closest limit of the arc when the aim is outside. */
        direction: MathUtils.normalizeAngle(isInArc ? aimDirection : bodyDirection + Math.sign(offset) * arc),
    };
}

/** Turns a direction toward another by the shortest way, without exceeding `maxAngle`. */
export function turnToward(direction: number, target: number, maxAngle: number): number {
    const difference = MathUtils.angleDifference(direction, target);
    return MathUtils.normalizeAngle(direction + Math.max(-maxAngle, Math.min(maxAngle, difference)));
}
