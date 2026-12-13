import { distance2D, type Point2D } from './geometry';

/**
 * A smooth curve through every control point (centripetal Catmull-Rom), sampled about every `step` units.
 * The centripetal form never loops or overshoots between unevenly spaced points.
 */
export function sampleCurve(controls: readonly Point2D[], step: number): Point2D[] {
    if (controls.length < 2) {
        return [...controls];
    }
    const first = controls[0];
    const last = controls[controls.length - 1];
    // Mirrored end points let the curve start and end on the first and last controls.
    const points = [
        mirror(controls[1], first),
        ...controls,
        mirror(controls[controls.length - 2], last),
    ];
    const samples: Point2D[] = [];
    for (let index = 1; index < points.length - 2; index++) {
        const [p0, p1, p2, p3] = points.slice(index - 1, index + 3);
        const count = Math.max(1, Math.ceil(distance2D(p1, p2) / step));
        for (let sample = 0; sample < count; sample++) {
            samples.push(interpolate(p0, p1, p2, p3, sample / count));
        }
    }
    samples.push(last);
    return samples;
}

function mirror(point: Point2D, center: Point2D): Point2D {
    return { x: 2 * center.x - point.x, y: 2 * center.y - point.y };
}

/** Barry-Goldman evaluation of the segment [p1, p2] at ratio `ratio`. */
function interpolate(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, ratio: number): Point2D {
    const knot = (a: Point2D, b: Point2D) => Math.max(Math.sqrt(distance2D(a, b)), 1e-6);
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    const t = t1 + (t2 - t1) * ratio;
    const blend = (a: Point2D, b: Point2D, from: number, to: number): Point2D => {
        const weight = (t - from) / (to - from);
        return { x: a.x + (b.x - a.x) * weight, y: a.y + (b.y - a.y) * weight };
    };
    const a1 = blend(p0, p1, t0, t1);
    const a2 = blend(p1, p2, t1, t2);
    const a3 = blend(p2, p3, t2, t3);
    const b1 = blend(a1, a2, t0, t2);
    const b2 = blend(a2, a3, t1, t3);
    return blend(b1, b2, t1, t2);
}
