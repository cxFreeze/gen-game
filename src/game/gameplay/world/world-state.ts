import { worldConfig } from './world-config';

export class WorldState {
    /** The player starts in the hub town, at the far left of the world. */
    readonly playerInitX = worldConfig.hub.x;
    readonly playerInitY = worldConfig.hub.y - worldConfig.hub.playerSpawnDistance;
}
