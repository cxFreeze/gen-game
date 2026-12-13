/** A point on the ground plane. */
export interface Point2D {
    readonly x: number;
    readonly y: number;
}

export function distance2D(a: Point2D, b: Point2D): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Distance from a point to the segment [a, b]. */
export function distanceToSegment(point: Point2D, a: Point2D, b: Point2D): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const ratio = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
    return Math.hypot(point.x - (a.x + ratio * dx), point.y - (a.y + ratio * dy));
}

/** Smallest distance from a point to the points of a densely sampled line. */
export function distanceToPoints(point: Point2D, points: readonly Point2D[]): number {
    let smallest = Infinity;
    for (const other of points) {
        smallest = Math.min(smallest, (point.x - other.x) ** 2 + (point.y - other.y) ** 2);
    }
    return Math.sqrt(smallest);
}
