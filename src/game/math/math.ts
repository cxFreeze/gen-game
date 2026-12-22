
export class MathUtils {

    static normalizeAngle(angle: number): number {
        angle = angle % (2 * Math.PI);
        return angle < 0 ? angle + 2 * Math.PI : angle;
    }

    /** Signed shortest rotation from one angle to another, from -π to π. */
    static angleDifference(from: number, to: number): number {
        const difference = MathUtils.normalizeAngle(to - from);
        return difference > Math.PI ? difference - 2 * Math.PI : difference;
    }
}

