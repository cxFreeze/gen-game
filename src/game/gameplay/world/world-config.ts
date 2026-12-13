import { ZoneType } from './world-types';

const chunkSize = 500;
/** The world is a long strip: its length runs along x, its height along y. */
const worldSize = { length: 16 * 2 * chunkSize, height: 16 * 2 * chunkSize / 5 };
const drawMargin = chunkSize + 30;
const safeDrawWorldSize = { length: worldSize.length - drawMargin, height: worldSize.height - drawMargin };

export const worldConfig = {
    chunkSize,
    biomeChunkSize: 2 * chunkSize,
    worldSize,
    safeDrawWorldSize,
    /** The starting town, at the center of the leftmost chunk on screen (the +x end), halfway up. */
    hub: {
        x: Math.round((safeDrawWorldSize.length / 2 - chunkSize / 2) / chunkSize) * chunkSize,
        y: 0,
        radius: 180,
        /** The player starts this far south of the hub center, facing its plaza. */
        playerSpawnDistance: 100,
    },
    hugeSizeRatio: 3,
    hugeSizeChance: 5,
    zoneCount: { [ZoneType.town]: 60 },
    spawnMinDistanceFromPlayerSpawn: 200,
};
