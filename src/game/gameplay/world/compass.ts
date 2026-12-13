import type { Point2D } from '../../math/geometry';

/**
 * Unit direction for an angle in degrees, clockwise on screen from north (+y).
 * The camera looks toward +z in a right-handed scene, so east, screen right, is −x.
 */
export function directionFromAngle(angle: number): Point2D {
    const radians = angle * Math.PI / 180;
    return { x: -Math.sin(radians), y: Math.cos(radians) };
}
