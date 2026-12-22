import type { Point2D } from '../../math/geometry';
import type { Region } from './regions';

export type PlaceKind = 'village' | 'town' | 'hamlet' | 'camp' | 'lair';

/** A place that held enemies is cleared once they are all dead. */
export type PlaceStatus = 'peaceful' | 'occupied' | 'cleared';

/** A place of the world, at the center of its chunk. */
export interface Place extends Point2D {
    readonly kind: PlaceKind;
    readonly chunk: string;
    readonly region: Region;
    /** No enemy ever appears there. */
    readonly isPeaceful: boolean;
}

export interface PlaceState extends Place {
    readonly status: PlaceStatus;
    /** Null when the place has enemies that are not known yet. */
    readonly remainingEnemies: number | null;
    /** A free spot near the center, for a reward. Null until the chunk of the place has loaded once. */
    readonly rewardPosition: Point2D | null;
}
