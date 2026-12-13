import { ZoneType } from './world-types';

const chunkSize = 500;
/** The world is a long strip: its length runs along x, its height along y. */
const worldSize = { length: 16 * 2 * chunkSize, height: 16 * 2 * chunkSize / 5 };
const drawMargin = chunkSize + 30;

export const worldConfig = {
    chunkSize,
    biomeChunkSize: 2 * chunkSize,
    worldSize,
    safeDrawWorldSize: { length: worldSize.length - drawMargin, height: worldSize.height - drawMargin },
    spawnNoDrawZone: 50,
    /** Distance between the player spawn and the left edge of the world. */
    spawnDistanceFromLeftEdge: 100,
    hugeSizeRatio: 3,
    hugeSizeChance: 5,
    zoneCount: { [ZoneType.town]: 60 },
    spawnMinDistanceFromPlayerSpawn: 200,
};
