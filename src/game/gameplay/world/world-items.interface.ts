import type { BiomeAssetType, ZoneAssetType } from './asset-types.interface';
import type { BiomeType, ZoneType } from './world-types';

/** An item type of a biome or a zone; it can have several visual variants. */
export type WorldAssetRef =
    | { kind: 'biome'; biome: BiomeType; asset: BiomeAssetType }
    | { kind: 'zone'; zone: ZoneType; asset: ZoneAssetType };

/**
 * Ground footprint and height of an item variant at its base size, around its origin.
 * x and z follow the rendered model axes; z is the world y of the ground plane.
 */
export interface AssetShape {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    height: number;
    /** Blocks characters and the placement of other items. */
    isSolid: boolean;
}

/** Physical description of the item variants, implemented by rendering from the loaded models. */
export interface WorldAssetShapes {
    getVariantCount(asset: WorldAssetRef): number;
    getShape(asset: WorldAssetRef, variant: number): AssetShape;
}

/** An item placed in the world; x and y are the ground plane, z the vertical offset. */
export interface WorldItemPlacement {
    asset: WorldAssetRef;
    variant: number;
    x: number;
    y: number;
    z: number;
    /** Rotation around the vertical axis, in radians. */
    rotation: number;
    sizeRatio: number;
}
