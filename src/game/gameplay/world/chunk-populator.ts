import { Random } from '../../math/random';
import type { PlacementAsset } from './placement-asset.interface';
import { isInChunkBounds } from './world-bounds';
import { worldConfig } from './world-config';
import type { AssetShape, WorldAssetRef, WorldAssetShapes, WorldItemPlacement } from './world-items.interface';
import type { WorldLayout } from './world-layout';
import type { BiomeItem, PlacementRules, ZoneItem } from './world-types';

interface Point {
    x: number;
    y: number;
}

/** Ground footprint of a placed item: its 4 corners and its 2 axes. */
interface Footprint {
    corners: Point[];
    axes: Point[];
}

type SpreadItem = BiomeItem | Extract<ZoneItem, { placement: PlacementRules }>;
type FixedItem = Extract<ZoneItem, { chunkPlacement: unknown }>;
type RingItem = Extract<ZoneItem, { ringPlacement: unknown }>;

/** Gap kept between a road edge and the items beside it; ground cover may grow this far onto the road, blurring its edge. */
const roadGap = { model: 4, groundCover: -5 };

/**
 * Fills a chunk with the items of its biome and zone; an item never overlaps a solid item placed before it.
 * Only fixed zone items (grounds, the hub layout) may lie on a road.
 */
export class ChunkPopulator {
    private readonly chunkSize = worldConfig.chunkSize;

    constructor(private readonly layout: WorldLayout, private readonly shapes: WorldAssetShapes) { }

    /** Always returns the same items for a chunk with a given world seed. */
    populate(chunkX: number, chunkY: number): WorldItemPlacement[] {
        const items: WorldItemPlacement[] = [];
        if (!this.layout.isInWorldBounds(chunkX, chunkY)) {
            return items;
        }
        const solids: Footprint[] = [];
        for (const request of this.layout.getItemsForChunk(chunkX, chunkY)) {
            if (request.kind === 'zone') {
                const { item, zone } = request;
                const asset: WorldAssetRef = { kind: 'zone', zone, asset: item.asset };
                if ('chunkPlacement' in item) {
                    const variant = item.chunkPlacement.variant ?? this.pickVariant(asset, `${item.asset}${chunkX}${chunkY}${zone}${chunkX}${chunkY}`);
                    this.placeFixedItem(item, asset, variant, chunkX, chunkY, items, solids);
                }
                else if ('ringPlacement' in item) {
                    this.placeRingItems(item, asset, `${item.asset}${chunkX}${chunkY}${zone}ring`, chunkX, chunkY, items, solids);
                }
                else {
                    this.spreadItems(item, asset, (x, y) => `${item.asset}${x}${y}${zone}`, false, chunkX, chunkY, items, solids);
                }
            }
            else if (!request.item.isGroundCover || !request.isInZone) {
                const { item } = request;
                const asset: WorldAssetRef = { kind: 'biome', biome: this.layout.biome, asset: item.asset };
                this.spreadItems(item, asset, (x, y) => `${item.asset}${x}${y}`, !!item.isGroundCover, chunkX, chunkY, items, solids);
            }
        }
        return items;
    }

    private placeFixedItem(item: FixedItem, asset: WorldAssetRef, variant: number, chunkX: number, chunkY: number, items: WorldItemPlacement[], solids: Footprint[]) {
        const { x, y, z, rotation = 0 } = item.chunkPlacement;
        const placement = { asset, variant, x: chunkX + x, y: chunkY + y, z, rotation, sizeRatio: 1 };
        const shape = this.shapes.getShape(asset, variant);
        if (shape.isSolid) {
            solids.push(this.getFootprint(shape, placement));
        }
        items.push(placement);
    }

    /** Evenly spread on the ring from a random angle; an item that would block a road or overlap is left out. */
    private placeRingItems(item: RingItem, asset: WorldAssetRef, seed: string, chunkX: number, chunkY: number, items: WorldItemPlacement[], solids: Footprint[]) {
        const { radius, count, sizeRatio = 0 } = item.ringPlacement;
        const total = count.min + Random.pickIndex(`${seed}count`, count.max - count.min + 1);
        const spacing = 2 * Math.PI / total;
        const startAngle = Random.randomRange(`${seed}angle`, 0, spacing);
        for (let index = 0; index < total; index++) {
            const angle = startAngle + index * spacing + Random.randomRange(`${seed}${index}shift`, -0.25, 0.25) * spacing;
            const x = radius * Math.cos(angle);
            const y = radius * Math.sin(angle);
            const variant = this.pickVariant(asset, `${seed}${index}`);
            const size = sizeRatio > 0 ? 1 + Random.randomRange(`${seed}${index}size`, -sizeRatio, sizeRatio) : 1;
            // The model front faces the ring center.
            const placement = { asset, variant, x: chunkX + x, y: chunkY + y, z: 0, rotation: Math.atan2(-x, -y), sizeRatio: size };
            if (this.claimSpace(placement, chunkX, chunkY, solids)) {
                items.push(placement);
            }
        }
    }

    private spreadItems(item: SpreadItem, asset: WorldAssetRef, getVariantSeed: (cellX: number, cellY: number) => string, isGroundCover: boolean,
        chunkX: number, chunkY: number, items: WorldItemPlacement[], solids: Footprint[]) {
        const rules = item.placement;
        const drawRate = this.layout.getDrawRate(this.layout.getDrawCount(item, chunkX, chunkY), rules.safeZone);
        const halfSize = this.chunkSize / 2;

        for (let xIndex = -halfSize; xIndex < halfSize; xIndex += rules.safeZone) {
            for (let yIndex = -halfSize; yIndex < halfSize; yIndex += rules.safeZone) {
                const cellX = chunkX + xIndex;
                const cellY = chunkY + yIndex;
                const variant = this.pickVariant(asset, getVariantSeed(cellX, cellY));
                const placementAsset = this.getPlacementAsset(`${item.asset}${variant}`, rules);
                if (!this.layout.randBoolItem(drawRate, `${placementAsset.name}draw`, cellX, cellY)) {
                    continue;
                }
                const placement = isGroundCover
                    ? this.placeGroundCover(asset, variant, placementAsset, cellX, cellY, chunkX, chunkY)
                    : this.placeModel(asset, variant, placementAsset, cellX, cellY, chunkX, chunkY, solids);
                if (placement) {
                    items.push(placement);
                }
            }
        }
    }

    private placeModel(asset: WorldAssetRef, variant: number, rules: PlacementAsset, cellX: number, cellY: number, chunkX: number, chunkY: number, solids: Footprint[]): WorldItemPlacement | undefined {
        const shape = this.shapes.getShape(asset, variant);
        const sizeRatio = rules.sizeRatio > 0 ? this.layout.getSizeRatio(rules, cellX, cellY) : 1;
        const sinking = rules.maxVerticalDisplacement > 0 ? this.layout.getDeviationZ(rules, cellX, cellY, shape.height) : 0;
        const rotation = this.layout.randNumberItem(`${rules.name}rotate`, cellX, cellY) / 100 * Math.PI * 2;
        const position = this.getDisplacedPosition(rules, cellX, cellY, chunkX, chunkY);
        const placement = { asset, variant, ...position, z: -sinking, rotation, sizeRatio };
        if (this.layout.isInClearing(position.x, position.y)) {
            return undefined;
        }
        return this.claimSpace(placement, chunkX, chunkY, solids) ? placement : undefined;
    }

    /**
     * Whether a model fits here: inside the world and its chunk, off the roads and clear of the solid items placed before it.
     * A solid model that fits keeps its space for the next items.
     */
    private claimSpace(placement: WorldItemPlacement, chunkX: number, chunkY: number, solids: Footprint[]): boolean {
        if (!this.layout.isInWorldBounds(placement.x, placement.y)) {
            return false;
        }
        const shape = this.shapes.getShape(placement.asset, placement.variant);
        const footprint = this.getFootprint(shape, placement);
        const radius = Math.max(...footprint.corners.map(corner => Math.hypot(corner.x - placement.x, corner.y - placement.y)));
        if (!this.isInChunk(footprint, chunkX, chunkY)
            || this.layout.isNearRoad(placement, radius + roadGap.model)
            || solids.some(solid => this.overlaps(solid, footprint))) {
            return false;
        }
        if (shape.isSolid) {
            solids.push(footprint);
        }
        return true;
    }

    private placeGroundCover(asset: WorldAssetRef, variant: number, rules: PlacementAsset, cellX: number, cellY: number, chunkX: number, chunkY: number): WorldItemPlacement | undefined {
        const sizeRatio = rules.sizeRatio > 0 ? this.layout.getSizeRatio(rules, cellX, cellY, false) : 1;
        const position = this.getDisplacedPosition(rules, cellX, cellY, chunkX, chunkY);
        if (!this.layout.isInWorldBounds(position.x, position.y) || this.layout.isInClearing(position.x, position.y) || this.layout.isNearRoad(position, roadGap.groundCover)) {
            return undefined;
        }
        return { asset, variant, ...position, z: 0, rotation: 0, sizeRatio };
    }

    /** Shifts the item inside its cell, mirroring the shift when it would leave the chunk. */
    private getDisplacedPosition(rules: PlacementAsset, cellX: number, cellY: number, chunkX: number, chunkY: number): Point {
        const halfSize = this.chunkSize / 2;
        const deviationX = this.layout.getDeviationX(rules, cellX, cellY);
        const deviationY = this.layout.getDeviationY(rules, cellX, cellY);
        let x = cellX + deviationX;
        let y = cellY + deviationY;
        if (x < chunkX - halfSize || x > chunkX + halfSize) {
            x -= 2 * deviationX;
        }
        if (y < chunkY - halfSize || y > chunkY + halfSize) {
            y -= 2 * deviationY;
        }
        return { x, y };
    }

    private pickVariant(asset: WorldAssetRef, seed: string): number {
        const count = this.shapes.getVariantCount(asset);
        return count > 1 ? Random.pickIndex(`${seed}rndast`, count) : 0;
    }

    private getPlacementAsset(name: string, rules: PlacementRules): PlacementAsset {
        return {
            name,
            safeZone: rules.safeZone,
            displacementRatio: rules.displacementRatio ?? 0,
            sizeRatio: rules.sizeRatio ?? 0,
            maxVerticalDisplacement: rules.maxVerticalDisplacement ?? 0,
        };
    }

    // FOOTPRINTS

    /** Rotation around the vertical axis follows the rendering convention: (x, y) → (x cos + y sin, y cos − x sin). */
    private getFootprint(shape: AssetShape, placement: WorldItemPlacement): Footprint {
        const cos = Math.cos(placement.rotation);
        const sin = Math.sin(placement.rotation);
        const ratio = placement.sizeRatio;
        const toWorld = (x: number, y: number): Point => ({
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

    private isInChunk(footprint: Footprint, chunkX: number, chunkY: number): boolean {
        const xs = footprint.corners.map(corner => corner.x);
        const ys = footprint.corners.map(corner => corner.y);
        return isInChunkBounds({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }, chunkX, chunkY, this.chunkSize);
    }

    /** Separating axis test between two rotated rectangles. */
    private overlaps(first: Footprint, second: Footprint): boolean {
        return [...first.axes, ...second.axes].every(axis => {
            const [firstMin, firstMax] = this.project(first, axis);
            const [secondMin, secondMax] = this.project(second, axis);
            return firstMax >= secondMin && secondMax >= firstMin;
        });
    }

    private project(footprint: Footprint, axis: Point): [number, number] {
        const values = footprint.corners.map(corner => corner.x * axis.x + corner.y * axis.y);
        return [Math.min(...values), Math.max(...values)];
    }
}
