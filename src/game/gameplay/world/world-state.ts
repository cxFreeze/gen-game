import { worldConfig } from './world-config';

export class WorldState {
    /** The player starts at the far left of the world, halfway up. */
    readonly playerInitX = -worldConfig.safeDrawWorldSize.length / 2 + worldConfig.spawnDistanceFromLeftEdge;
    readonly playerInitY = 0;
}
