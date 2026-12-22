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
        fireArc: 100 * Math.PI / 180,
        rollCooldown: 1100,
        shieldCapacity: 0,
    } satisfies PlayerStats,
    /** Limits that no upgrade or item can exceed. */
    limits: {
        maxHealth: 100,
        maxFireRate: 10,
        maxFireArc: Math.PI,
        minRollCooldown: 400,
    },
    hitRadius: 6,
    /** Turn speeds of the body, in radians per second. */
    movingTurnSpeed: 8,
    idleTurnSpeed: 540 * Math.PI / 180,
    roll: {
        distance: 110,
        duration: 320,
        /** From the start of the roll. */
        invulnerability: 250,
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
