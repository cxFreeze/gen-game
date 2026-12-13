import type { AssetShape, WorldAssetRef, WorldAssetShapes } from '../../gameplay/world/world-items.interface';
import { AssetManager } from '../assets/assets';
import { GG3DAsset } from '../assets/gg-asset';

/** Measures the loaded models so that gameplay can place items without overlaps. */
export class AssetShapes implements WorldAssetShapes {
    private readonly shapes = new Map<GG3DAsset, AssetShape>();

    getVariantCount(asset: WorldAssetRef): number {
        return AssetManager.getVariants(asset).length;
    }

    getShape(asset: WorldAssetRef, variant: number): AssetShape {
        const model = AssetManager.getVariants(asset)[variant];
        if (!(model instanceof GG3DAsset)) {
            throw new Error(`Variant ${variant} of ${asset.asset} has no 3D model`);
        }
        let shape = this.shapes.get(model);
        if (!shape) {
            shape = this.measure(model);
            this.shapes.set(model, shape);
        }
        return shape;
    }

    /** Footprint of the model bounding box at the asset scale. */
    private measure(model: GG3DAsset): AssetShape {
        const { minimum, maximum } = model.mesh.getBoundingInfo().boundingBox;
        return {
            minX: minimum.x * model.scale,
            maxX: maximum.x * model.scale,
            minZ: minimum.z * model.scale,
            maxZ: maximum.z * model.scale,
            height: (maximum.y - minimum.y) * model.scale,
            isSolid: !model.ignoreCollisions,
        };
    }
}
