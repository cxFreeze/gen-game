import type { CharacterStats } from '../characters/character-stats.interface';

/** Statistics that can change during a run. */
export interface PlayerStats extends CharacterStats {
    /** Largest angle between the body and the aim that allows firing, on each side, in radians. */
    fireArc: number;
    /** Milliseconds between the end of a roll and the next one. */
    rollCooldown: number;
    /** Shield points that come back after a while without damage. */
    shieldCapacity: number;
    /** Projectiles that leave with each shot. */
    projectileCount: number;
    /** Chance, from 0 to 1, that a projectile deals double damage. */
    criticalChance: number;
    /** Enemies that a projectile passes through before it stops. */
    piercing: number;
    /** Times a projectile bounces to another enemy. */
    ricochets: number;
    /** Part of the damage also dealt around each impact. */
    explosionDamage: number;
    /** Turn speed of the projectiles toward a close enemy, in radians per second. */
    homing: number;
    /** Charges, or cold hits, given to an enemy by each projectile. */
    burn: number;
    poison: number;
    frost: number;
    /** Factors on the crystals collected and on the chances of finding hearts. */
    crystalGain: number;
    heartChance: number;
    /** Health restored each time enough enemies are defeated. */
    lifeSteal: number;
}

/** One effect on one statistic. Upgrades and items each produce a list of them. */
export interface StatModifier {
    readonly stat: keyof PlayerStats;
    /** Fixed bonus, applied before every multiplier. */
    readonly add?: number;
    /** Factor: 1.2 for +20%, 0.88 for -12%. */
    readonly multiply?: number;
}
