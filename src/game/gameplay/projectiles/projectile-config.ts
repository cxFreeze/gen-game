/** Distances are in world units, durations in milliseconds, angles in radians. */
export const projectileConfig = {
    maxCount: 300,
    ricochet: { maxDistance: 120, damageRatio: 0.7 },
    explosionRadius: 35,
    homing: {
        maxDistance: 150,
        /** Only an enemy ahead attracts a projectile: largest angle on each side. */
        maxAngle: Math.PI / 2,
        /** Time between two turns: each one looks for the obstacles of the new way. */
        interval: 50,
        /** Smaller turns are ignored. */
        minAngle: Math.PI / 180,
    },
};
