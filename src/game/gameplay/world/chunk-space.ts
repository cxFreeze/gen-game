import type { Point2D } from '../../math/geometry';
import { isInChunkBounds } from './world-bounds';
import { worldConfig } from './world-config';
import type { AssetShape, WorldItemPlacement } from './world-items.interface';

/** Ground footprint of a placed item: its 4 corners and its 2 axes. */
export interface Footprint {
    readonly corners: readonly Point2D[];
    readonly axes: readonly Point2D[];
}

/** Rotation around the vertical axis follows the rendering convention: (x, y) → (x cos + y sin, y cos − x sin). */
export function getFootprint(shape: AssetShape, placement: WorldItemPlacement): Footprint {
    const cos = Math.cos(placement.rotation);
    const sin = Math.sin(placement.rotation);
    const ratio = placement.sizeRatio;
    const toWorld = (x: number, y: number): Point2D => ({
        x: placement.x + (x * cos + y * sin) * ratio,
        y: placement.y + (y * cos - x * sin) * ratio,
    });
    return {
        corners: [
            toWorld(shape.minX, shape.minZ),
            toWorld(shape.maxX, shape.minZ),
            toWorld(shape.maxX, shape.maxZ),
            toWorld(shape.minX, shape.maxZ),
        ],
        axes: [{ x: cos, y: -sin }, { x: sin, y: cos }],
    };
}

/** The ground taken by the solid items of a chunk. */
export class ChunkSpace {
    private readonly solids: Footprint[] = [];

    constructor(private readonly chunkX: number, private readonly chunkY: number) { }

    addSolid(footprint: Footprint) {
        this.solids.push(footprint);
    }

    /** Whether an item stays inside the chunk, clear of the solid items. */
    isFreeForItem(footprint: Footprint): boolean {
        const xs = footprint.corners.map(corner => corner.x);
        const ys = footprint.corners.map(corner => corner.y);
        return this.isInChunk(Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys))
            && !this.solids.some(solid => overlaps(solid, footprint));
    }

    /** Whether a disc stays inside the chunk, clear of the solid items. */
    isFree({ x, y }: Point2D, radius: number): boolean {
        return this.isInChunk(x - radius, x + radius, y - radius, y + radius)
            && this.solids.every(solid => distanceToFootprint({ x, y }, solid) >= radius);
    }

    private isInChunk(minX: number, maxX: number, minY: number, maxY: number): boolean {
        return isInChunkBounds({ minX, maxX, minY, maxY }, this.chunkX, this.chunkY, worldConfig.chunkSize);
    }
}

/** Separating axis test between two rotated rectangles. */
function overlaps(first: Footprint, second: Footprint): boolean {
    return [...first.axes, ...second.axes].every(axis => {
        const [firstMin, firstMax] = project(first, axis);
        const [secondMin, secondMax] = project(second, axis);
        return firstMax >= secondMin && secondMax >= firstMin;
    });
}

/** Distance from a point to the rectangle; 0 inside. */
function distanceToFootprint(point: Point2D, footprint: Footprint): number {
    const gaps = footprint.axes.map(axis => {
        const [min, max] = project(footprint, axis);
        const along = point.x * axis.x + point.y * axis.y;
        return Math.max(min - along, 0, along - max);
    });
    return Math.hypot(...gaps);
}

function project(footprint: Footprint, axis: Point2D): [number, number] {
    const values = footprint.corners.map(corner => corner.x * axis.x + corner.y * axis.y);
    return [Math.min(...values), Math.max(...values)];
}
