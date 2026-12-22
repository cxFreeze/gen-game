import { distance2D, type Point2D } from '../../math/geometry';

/** A circle that nobody enters nor leaves while its wall is up. */
export class Arena {
    constructor(readonly center: Point2D, readonly radius: number) {}

    /** Whether a point is inside, at least this far from the wall. */
    contains(point: Point2D, margin = 0): boolean {
        return distance2D(point, this.center) <= this.radius - margin;
    }

    /** The closest point inside, at least this far from the wall. */
    clamp(point: Point2D, margin = 0): Point2D {
        const distance = distance2D(point, this.center);
        const maxDistance = this.radius - margin;
        if (distance <= maxDistance) {
            return point;
        }
        const ratio = maxDistance / distance;
        return { x: this.center.x + (point.x - this.center.x) * ratio, y: this.center.y + (point.y - this.center.y) * ratio };
    }

    /** Whether a round body may move: never through the wall, but always away from it. */
    isMoveAllowed(from: Point2D, to: Point2D, bodyRadius: number): boolean {
        const start = distance2D(from, this.center);
        const end = distance2D(to, this.center);
        return start <= this.radius
            ? end + bodyRadius <= this.radius || end < start
            : end - bodyRadius >= this.radius || end > start;
    }

    /** Distance from a point inside to the wall, along a world angle: 0 is +y, a quarter turn +x. */
    distanceToWall(from: Point2D, direction: number): number {
        const x = from.x - this.center.x;
        const y = from.y - this.center.y;
        const along = x * Math.sin(direction) + y * Math.cos(direction);
        const gapSquared = along * along + this.radius * this.radius - x * x - y * y;
        return gapSquared <= 0 ? 0 : Math.max(0, Math.sqrt(gapSquared) - along);
    }
}
