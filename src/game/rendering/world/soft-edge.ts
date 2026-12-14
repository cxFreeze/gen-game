import { Random } from '../../math/random';

/** One wave of an edge wobble: `frequency` waves per unit of the wobble input. */
export interface WobbleWave {
    readonly frequency: number;
    readonly weight: number;
}

/** Small random bumps on top of the wobble, as a ratio of the wobble amplitude. */
export const edgeRoughness = 0.25;

/**
 * A smooth value in about [−1, 1] that wanders along an edge, the same for a given seed.
 * The input is a distance along a road, or a turn ratio around a disc with whole frequencies.
 */
export function createWobble(seed: string, waves: readonly WobbleWave[]): (along: number) => number {
    const phases = waves.map((_, index) => Random.randomRange(`${seed}phase${index}`, 0, 2 * Math.PI));
    return along => waves.reduce((sum, wave, index) => sum + wave.weight * Math.sin(2 * Math.PI * wave.frequency * along + phases[index]), 0);
}

/** A random bump in [−edgeRoughness, edgeRoughness]. */
export function roughness(seed: string): number {
    return Random.randomRange(seed, -1, 1) * edgeRoughness;
}
