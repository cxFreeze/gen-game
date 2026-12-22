/** Rules shared by every enemy type. Distances are in world units, durations in milliseconds, angles in radians. */
export const enemyConfig = {
    /** A longer frame counts as this much, so that nothing jumps after a freeze. */
    maxFrameTime: 100,
    idle: { minDuration: 3000, maxDuration: 7000 },
    wander: {
        /** Chance to walk after a rest; otherwise the enemy rests again. */
        chance: 0.4,
        /** Part of the normal speed. */
        speedRatio: 0.6,
        maxDuration: 8000,
    },
    alertDuration: 400,
    /** Within this part of its detection range, an enemy notices the player even without seeing it. */
    closeDetectionRatio: 0.6,
    /** Beyond this many times its detection range for `lostDelay`, an enemy forgets the player. */
    lostRatio: 1.8,
    lostDelay: 4000,
    /** Farthest a chasing enemy goes from its spawn point. */
    leashDistance: 500,
    /** An enemy that enters combat calls the members of its group within this distance. */
    groupAlertDistance: 150,
    /** Close enough to the spawn point to be home. */
    homeDistance: 10,
    /** An enemy that cannot get home in this many times the expected duration settles where it is. */
    maxReturnRatio: 3,
    /** Time between two looks at the player. */
    sightInterval: 150,
    turnSpeed: Math.PI * 1.5,
    separation: {
        /** Free space kept between two enemies. */
        margin: 6,
        /** Slowest push, for enemies that hardly walk. */
        minSpeed: 30,
    },
    /** Smallest angle between two attackers around the player. */
    surroundGap: Math.PI / 3,
    /** Obstacle avoidance: how long an enemy pushes against something before going around it, and for how long. */
    avoidance: { delay: 150, duration: 900, angle: Math.PI / 3, minProgress: 0.2 },
    /** How long the strike phase of a shot lasts, for the rendering. The shot leaves at its start. */
    shotStrikeDuration: 120,
    /** First attack of a fight: random extra delay, so that a group does not strike as one. */
    maxFirstDelay: 500,
    elite: { health: 2.5, scale: 1.4, damage: 5 },
};
