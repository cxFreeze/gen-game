import type { StatusResistance } from '../../combat/status-effects';

/** Durations are in milliseconds, distances in world units, speeds in world units per second, angles in radians. */
const degrees = Math.PI / 180;

export type BossPhase = 1 | 2 | 3;

export const bossConfig = {
    health: 2600,
    hitRadius: 38,
    /** Dealt by its body, on the ground or when it lands. */
    contactDamage: 10,
    /** Extra distance at which its body touches the player, who cannot get closer. */
    contactTolerance: 1,
    /** The next phase starts when this part of the health is left. */
    phaseThresholds: [0.66, 0.33],
    arena: {
        /** The fight starts when the player is closer than this to the center of the lair. */
        triggerDistance: 180,
        wallRadius: 205,
        /** The player stops this far from the wall. */
        playerMargin: 6,
        /** The boss lands at least this far from the wall, beside its own radius. */
        landingMargin: 15,
    },
    wakeDuration: 1000,
    /** The boss does nothing during a change of phase. */
    phaseChangeDuration: 1000,
    /** Rest between two attacks. */
    pauses: { 1: 1200, 2: 900, 3: 700 } satisfies Record<BossPhase, number>,
    /** After this time, the rests get shorter. */
    rage: { delay: 150000, pauseRatio: 0.7 },
    turnSpeed: 2.5,
    projectile: {
        damage: 5,
        radius: 3,
        /** Projectiles vanish this far behind the wall. */
        rangeBeyondWall: 15,
    },
    resistance: { damageRatio: 0.5, slowdown: 0.85, canFreeze: false } satisfies StatusResistance,
    attacks: {
        ring: { announcement: 600, count: 3, interval: 600, projectiles: 16, speed: 130, recovery: 300 },
        fan: { announcement: 500, count: 3, interval: 350, projectiles: 5, angle: 50 * degrees, speed: 160, recovery: 300 },
        slam: {
            /** Time in the air, during which the landing is marked on the ground. */
            announcement: 1000,
            projectiles: 24,
            speed: 110,
            /** Time on the ground after each landing. */
            recovery: 400,
            jumps: { 1: 1, 2: 1, 3: 3 } satisfies Record<BossPhase, number>,
        },
        spiral: {
            announcement: 500,
            duration: 4000,
            interval: 80,
            turnSpeed: 140 * degrees,
            speed: 130,
            arms: { 1: 2, 2: 2, 3: 4 } satisfies Record<BossPhase, number>,
            /** The arms turn back this long after their start; null when they never do. */
            reversal: { 1: null, 2: null, 3: 2000 } satisfies Record<BossPhase, number | null>,
            recovery: 300,
        },
        summon: {
            announcement: 800,
            count: 4,
            /** Most servants alive at once. */
            maxAlive: 6,
            /** Between the bodies of the boss and of a new servant. */
            distance: 18,
            recovery: 400,
        },
        rain: {
            count: 10,
            duration: 3000,
            /** From the appearance of a circle to the fall of its drop. */
            fallDelay: 900,
            radius: 24,
            damage: 5,
            /** Farthest from the player a circle appears. */
            spread: 85,
            /** One circle out of this many appears right under the player. */
            aimedEvery: 3,
        },
    },
};
