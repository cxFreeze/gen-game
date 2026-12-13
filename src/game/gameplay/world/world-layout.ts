import type { Point2D } from '../../math/geometry';
import { WorldPlacement } from './world-placement';
import { worldConfig } from './world-config';
import { isInWorldBounds } from './world-bounds';
import { BiomeType, ZoneType, type BiomeItem, type ZoneItem } from './world-types';
import { Biomes } from './biomes';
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

export class WorldLayout extends WorldPlacement {
    readonly biome = BiomeType.forest;
    readonly ground = Biomes.biomes[BiomeType.forest].ground;
    readonly roadNetwork = new RoadNetwork();
    private readonly zones = new Map<string, ZoneType>();

    constructor(spawn: { playerInitX: number; playerInitY: number }) {
        super({
            x: spawn.playerInitX,
            y: spawn.playerInitY,
            minDistance: worldConfig.spawnMinDistanceFromPlayerSpawn,
        });
        for (const site of [...this.roadNetwork.towns, ...this.roadNetwork.sites]) {
            this.zones.set(this.getChunk(site.x, site.y), site.zone);
        }
        this.zones.set(this.getChunk(worldConfig.hub.x, worldConfig.hub.y), ZoneType.hub);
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

    /** Inside the clearing of the hub, a hamlet or a camp, where no biome item grows. */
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
