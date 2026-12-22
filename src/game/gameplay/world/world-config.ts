const chunkSize = 500;
/** The world is a long strip: its length runs along x, its height along y. */
const worldSize = { length: 16 * 2 * chunkSize, height: 16 * 2 * chunkSize / 5 };
const drawMargin = chunkSize + 30;
const safeDrawWorldSize = { length: worldSize.length - drawMargin, height: worldSize.height - drawMargin };
/** Center of the leftmost chunk on screen (the +x end). The boss lair mirrors it at the other end. */
const hubX = Math.round((safeDrawWorldSize.length / 2 - chunkSize / 2) / chunkSize) * chunkSize;

export const worldConfig = {
    chunkSize,
    biomeChunkSize: 2 * chunkSize,
    worldSize,
    safeDrawWorldSize,
    /** The starting town, at the center of the leftmost chunk on screen (the +x end), halfway up. */
    hub: {
        x: hubX,
        y: 0,
        radius: 220,
        /** No enemy appears within this distance of the hub center. */
        safeRadius: 900,
        /** Enemies stay at least this far from the edge of the village. */
        enemyMargin: 200,
        /** A chasing enemy this close to that limit gives up. */
        enemyLimitTolerance: 5,
        /** The player starts this far south of the hub center, facing its plaza. */
        playerSpawnDistance: 100,
        /** Where the two main roads leave the hub, through gaps of its house ring: degrees clockwise on screen from north. */
        roadExitAngles: { north: 100, south: 175 },
    },
    /** The clearing of the boss, at the opposite end of the world, open to the west: the hub side. */
    lair: {
        x: -hubX,
        y: 0,
        radius: 220,
        /** No forest enemy appears within this distance of the lair center. */
        safeRadius: 600,
        /** Hamlets and camps, then road forks, keep at least this far from the lair center. */
        siteMinDistance: 1100,
        forkMinDistance: 800,
    },
    /** The two main towns, one in the north half and one in the south half. */
    towns: {
        /** Towns stay at least 1 750 away from the lair. */
        minX: -hubX + 1750,
        /** Towns stay out of the left third of the world, on the hub side. */
        maxX: safeDrawWorldSize.length / 2 - safeDrawWorldSize.length / 3,
        plazaRadius: 60,
    },
    roads: {
        /** Every road, main, side or linking, has the same width, so that a side road can pass for the main one. */
        width: 36,
        /** Distance between the control points of a main road, and the random sway of each point. */
        controlPointSpacing: 1400,
        swayAlong: 280,
        swayAcross: 500,
        /** Main roads keep to their half of the world, at least this far from the middle line. */
        middleLineMargin: 150,
        /**
         * Angle in degrees between the two roads leaving a shallow fork. Each one turns half of it from the incoming road,
         * so that neither looks like the way straight on.
         */
        forkAngle: { min: 25, max: 45 },
        /** Some side roads leave at about a right angle instead, the road they leave going on straight. */
        wideForkChance: 0.2,
        wideForkAngle: { min: 80, max: 100 },
        /** Length over which a road bends away at a shallow fork, then eases back onto its course. */
        forkBendLength: 300,
        /** Roads linking the two main roads, and how far ahead of its start a link joins the other road. */
        linkCount: 2,
        linkAhead: { min: 1200, max: 2400 },
        /** Points sampled along the curves. */
        sampleStep: 20,
    },
    /** Hamlets and monster camps: a few hamlets on each main road, the others at the end of side roads. */
    sites: {
        count: 15,
        hamletsPerMainRoad: { min: 1, max: 2 },
        /** Share of hamlets among the places at the end of side roads; the others are camps. */
        hamletChance: 0.3,
        /** Share of the hamlets held by monsters; the first one along each main road is always peaceful. */
        occupiedHamletChance: 0.5,
        minSpacing: 650,
        branchLength: { min: 700, max: 1200 },
        hamletRadius: 140,
        campRadius: 90,
    },
    hugeSizeRatio: 3,
    hugeSizeChance: 5,
};
