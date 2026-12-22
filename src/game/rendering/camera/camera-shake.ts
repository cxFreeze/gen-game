import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Impact } from '../../gameplay/combat/impact.interface';

interface Shake {
    /** World units: a view 1 000 pixels high shows about 340 of them. */
    readonly amplitude: number;
    /** Seconds. */
    readonly duration: number;
}

const shakes: Readonly<Record<Impact, Shake>> = {
    slam: { amplitude: 4, duration: 0.25 },
    charge: { amplitude: 3, duration: 0.22 },
    'player-hit': { amplitude: 2, duration: 0.18 },
    explosion: { amplitude: 1, duration: 0.15 },
};
/** Oscillations per second along each axis of the ground; different, so that the camera does not move along a line. */
const frequency = { x: 11, z: 14 };

/** A short damped shake. One at a time: a new impact replaces the current one only when it is stronger than what is left of it. */
export class CameraShake {
    /** Where the camera is, relative to its normal position. */
    readonly offset = Vector3.Zero();
    private shake: Shake | null = null;
    private elapsed = 0;

    play(impact: Impact) {
        const shake = shakes[impact];
        if (shake.amplitude > this.strength) {
            this.shake = shake;
            this.elapsed = 0;
        }
    }

    update(deltaSeconds: number) {
        this.elapsed += deltaSeconds;
        const { strength } = this;
        if (strength === 0) {
            this.shake = null;
        }
        this.offset.set(
            strength * Math.sin(2 * Math.PI * frequency.x * this.elapsed),
            0,
            strength * Math.sin(2 * Math.PI * frequency.z * this.elapsed),
        );
    }

    /** Amplitude left, in world units. */
    private get strength() {
        return this.shake ? this.shake.amplitude * Math.max(0, 1 - this.elapsed / this.shake.duration) ** 2 : 0;
    }
}
