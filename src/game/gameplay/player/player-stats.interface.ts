import type { CharacterStats } from '../characters/character-stats.interface';

/** Statistics that can change during a run. */
export interface PlayerStats extends CharacterStats {
    /** Largest angle between the body and the aim that allows firing, on each side, in radians. */
    fireArc: number;
    /** Milliseconds between the end of a roll and the next one. */
    rollCooldown: number;
    /** Shield points that come back after a while without damage. */
    shieldCapacity: number;
}

/** One effect on one statistic. Upgrades and items each produce a list of them. */
export interface StatModifier {
    readonly stat: keyof PlayerStats;
    /** Fixed bonus, applied before every multiplier. */
    readonly add?: number;
    /** Factor: 1.2 for +20%, 0.88 for -12%. */
    readonly multiply?: number;
}
