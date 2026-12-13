import type { Biome3DAssetType, BiomeAssetType, EnemyAsset, ZoneAssetType } from './asset-types.interface';

export enum BiomeType { forest = 1 }
export enum ZoneType { town = 1, hub = 2 }

export interface Biome {
    ground: Biome3DAssetType;
    items: BiomeItem[];
    enemySpawns?: EnemySpawn[];
}

export interface Zone {
    ground: ZoneAssetType;
    items: ZoneItem[];
    enemySpawns?: EnemySpawn[];
}

/** How items of one type spread over a chunk. */
export interface PlacementRules {
    /** Side of the grid cell holding at most one item; also scales the draw rate. */
    safeZone: number;
    /** Random shift inside the cell, as a ratio of the cell size. */
    displacementRatio?: number;
    /** Random size variation; 0 keeps every item at its base size. */
    sizeRatio?: number;
    /** Random sinking into the ground, as a ratio of the item height. */
    maxVerticalDisplacement?: number;
}

export interface BiomeItem {
    asset: BiomeAssetType;
    /** Items per 1000 × 1000 area. */
    drawCount: number;
    boostDrawCount?: number;
    boostDrawCountRate?: number;
    placement: PlacementRules;
    /** Small decoration that never blocks space, is allowed near the spawn and is left out of zones. */
    isGroundCover?: boolean;
}

/** A zone item spread over the chunk, or placed once at a fixed offset from the chunk center. */
export type ZoneItem = {
    asset: ZoneAssetType;
    /** Items per 1000 × 1000 area. */
    drawCount: number;
    placement: PlacementRules;
} | {
    asset: ZoneAssetType;
    chunkPlacement: FixedPlacement;
};

export interface FixedPlacement {
    x: number;
    y: number;
    z: number;
    /** Rotation around the vertical axis, in radians; 0 by default. */
    rotation?: number;
    /** Visual variant, in catalog order; picked at random by default. */
    variant?: number;
}

export interface EnemySpawn {
    enemy: EnemyAsset;
    spawnRate: number;
}
