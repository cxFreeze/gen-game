import { Random } from '../../math/random';

/** One wave of an edge wobble: `frequency` waves per unit of the wobble input. */
export interface WobbleWave {
    readonly frequency: number;
    readonly weight: number;
}

/**
 * Soft edges make grounds and roads transparent. Babylon draws transparent meshes after the opaque ones, without depth,
 * by alpha index then back to front: grounds go first, then roads in their layer order, so that they never cover
 * the transparent meshes above them, such as projectiles, which keep the default, highest alpha index.
 * Particles have no alpha index: `drawAboveGrounds` in `effects/particle-layer.ts` puts them after all of these.
 */
export const groundAlphaIndex = 0;
export function roadAlphaIndex(layer: number): number {
    return 1 + layer;
}
/** Marks on the ground: over every road, under everything else. */
export const groundMarkAlphaIndex = 100000;
/** The jelly around the arena: over the ground and its marks, under the projectiles. */
export const arenaWallAlphaIndex = groundMarkAlphaIndex + 1;

/** Small random bumps on top of the wobble, as a ratio of the wobble amplitude. */
const edgeRoughness = 0.25;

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
