import type { PlayerStats } from './player-stats.interface';

/** Angles are in radians and durations in milliseconds. */
export const playerConfig = {
    /** Statistics without any upgrade or item. */
    stats: {
        health: 40,
        damage: 10,
        speed: 85 / 30,
        fireRate: 2,
        projectileSpeed: 10,
        range: 250,
        firingSpeed: 0.7,
        rollCooldown: 1100,
        shieldCapacity: 0,
        projectileCount: 1,
        criticalChance: 0,
        doubleShotChance: 0,
        piercing: 0,
        ricochets: 0,
        explosionDamage: 0,
        homing: 0,
        burn: 0,
        poison: 0,
        frost: 0,
        crystalGain: 1,
        heartChance: 1,
        recoveryChance: 0,
    } satisfies PlayerStats,
    /** Limits that no upgrade or item can exceed. */
    limits: {
        maxHealth: 100,
        maxFireRate: 10,
        maxFiringSpeed: 1,
        minRollCooldown: 400,
        maxProjectileCount: 4,
        maxCriticalChance: 1,
    },
    shot: {
        /** Angle between two projectiles of the same shot. */
        spread: 8 * Math.PI / 180,
        /** Damage of each projectile, for shots of 1, 2, 3 then 4 projectiles. */
        damageRatios: [1, 0.7, 0.55, 0.45],
        criticalDamage: 2,
        /** Angle between a shot and its repetition: half the spread, so that every projectile can be seen. */
        doubleShotAngle: 4 * Math.PI / 180,
    },
    /** Health restored by a defeated enemy, when the draw succeeds. */
    recoveryHealth: 5,
    hitRadius: 6,
    /** Turn speeds of the body, in radians per second: toward the movement, and in the aiming stance. */
    movingTurnSpeed: 8,
    aimTurnSpeed: 540 * Math.PI / 180,
    /**
     * Angle between the movement and the aim beyond which an aiming player walks backward, and below which it walks
     * forward again. The torso can turn as far as `start`, so the rifle reaches the aim in both cases.
     */
    backwardWalk: { start: 110 * Math.PI / 180, end: 70 * Math.PI / 180 },
    /** After the trigger is released, the player keeps aiming for this long. Its speed comes back at once. */
    aimHold: 400,
    roll: {
        distance: 65,
        duration: 300,
        /** From the start of the roll. */
        invulnerability: 240,
        /** The roll stops when an obstacle takes away more than this part of a step. */
        maxBlockedRatio: 0.5,
    },
    /** Invulnerability after a hit. */
    hitProtection: 700,
    shield: {
        maxTemporaryPoints: 40,
        /** Time without damage before the shield starts to come back. */
        regenerationDelay: 5000,
        regenerationInterval: 1500,
        regenerationPoints: 5,
    },
};
