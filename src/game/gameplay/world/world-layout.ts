import type { Point2D } from '../../math/geometry';
import { WorldPlacement } from './world-placement';
import { worldConfig } from './world-config';
import { isInWorldBounds } from './world-bounds';
import { BiomeType, ZoneType, type BiomeItem, type ZoneItem } from './world-types';
import { Biomes } from './biomes';
import type { Place, PlaceKind } from './place.interface';
import { getRegion } from './regions';
import { RoadNetwork } from './road-network';

export type ItemLoadRequest = {
    kind: 'biome';
    item: BiomeItem;
    /** The chunk holds a zone that keeps ground cover out of the whole chunk. */
    isInZone: boolean;
} | {
    kind: 'zone';
    item: ZoneItem;
    zone: ZoneType;
};

const placeKinds: Readonly<Record<ZoneType, PlaceKind>> = {
    [ZoneType.hub]: 'village',
    [ZoneType.town]: 'town',
    [ZoneType.hamlet]: 'hamlet',
    [ZoneType.camp]: 'camp',
    [ZoneType.lair]: 'lair',
};

export class WorldLayout extends WorldPlacement {
    readonly biome = BiomeType.forest;
    readonly ground = Biomes.biomes[BiomeType.forest].ground;
    readonly roadNetwork = new RoadNetwork();
    /** The village, the towns, the hamlets and camps, then the lair. */
    readonly places: readonly Place[];
    private readonly zones = new Map<string, ZoneType>();

    constructor() {
        super();
        const { hub, lair } = worldConfig;
        this.places = [
            this.addPlace(hub, ZoneType.hub, true),
            ...this.roadNetwork.towns.map(town => this.addPlace(town, town.zone, false)),
            ...this.roadNetwork.sites.map(site => this.addPlace(site, site.zone, site.zone === ZoneType.hamlet && !site.isOccupied)),
            this.addPlace(lair, ZoneType.lair, false),
        ];
    }

    private addPlace({ x, y }: Point2D, zone: ZoneType, isPeaceful: boolean): Place {
        const chunk = this.getChunk(x, y);
        this.zones.set(chunk, zone);
        return { kind: placeKinds[zone], x, y, chunk, region: getRegion(x), isPeaceful };
    }

    getItemsForChunk(x: number, y: number): ItemLoadRequest[] {
        const zone = this.zones.get(this.getChunk(x, y));
        // A zone with a clearing keeps the rest of its chunk covered.
        const isInZone = !!zone && !Biomes.zones[zone].clearingRadius;
        const biomeItems: ItemLoadRequest[] = Biomes.biomes[BiomeType.forest].items.map(item => ({ kind: 'biome', item, isInZone }));
        const zoneItems: ItemLoadRequest[] = zone ? Biomes.zones[zone].items.map(item => ({ kind: 'zone', item, zone })) : [];
        return [...zoneItems, ...biomeItems];
    }

    /** Items per 1000 × 1000 area; some biome chunks get a boosted count. */
    getDrawCount(item: { asset: string; drawCount: number; boostDrawCount?: number; boostDrawCountRate?: number }, x: number, y: number) {
        if (item.boostDrawCount && item.boostDrawCountRate
            && this.randBoolItem(item.boostDrawCountRate, item.asset + this.getBiomeChunk(x, y), 0, 0)) {
            return item.boostDrawCount;
        }
        return item.drawCount;
    }

    getDrawRate(drawCount: number, safeZone: number) {
        return drawCount * safeZone ** 2 / 1000000;
    }

    getZoneForChunk(chunk: string) {
        return this.zones.get(chunk) ?? null;
    }

    isInWorldBounds(x: number, y: number) {
        return isInWorldBounds(x, y, worldConfig.safeDrawWorldSize);
    }

    /** Inside the clearing of the hub, a hamlet, a camp or the lair, where no biome item grows. */
    isInClearing(x: number, y: number) {
        const zone = this.zones.get(this.getChunk(x, y));
        const radius = zone ? Biomes.zones[zone].clearingRadius : undefined;
        if (!radius) {
            return false;
        }
        const { chunkSize } = worldConfig;
        const centerX = Math.round(x / chunkSize) * chunkSize;
        const centerY = Math.round(y / chunkSize) * chunkSize;
        return (x - centerX) ** 2 + (y - centerY) ** 2 < radius ** 2;
    }

    /** Whether a disc around the point touches a road; the point's chunk must hold the whole disc. */
    isNearRoad(point: Point2D, radius: number) {
        return this.roadNetwork.isNearRoad(point, radius);
    }
}
