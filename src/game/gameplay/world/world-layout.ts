import { WorldPlacement } from './world-placement';
import { worldConfig } from './world-config';
import { isInWorldBounds } from './world-bounds';
import { BiomeType, ZoneType, type BiomeItem, type ZoneItem } from './world-types';
import { Biomes } from './biomes';

export type ItemLoadRequest = {
    kind: 'biome';
    item: BiomeItem;
    /** The chunk also holds a zone. */
    isInZone: boolean;
} | {
    kind: 'zone';
    item: ZoneItem;
    zone: ZoneType;
};

export class WorldLayout extends WorldPlacement {
    readonly biome = BiomeType.forest;
    readonly ground = Biomes.biomes[BiomeType.forest].ground;
    private readonly zones = new Map<string, ZoneType>();

    constructor(spawn: { playerInitX: number; playerInitY: number }) {
        super({
            x: spawn.playerInitX,
            y: spawn.playerInitY,
            minDistance: worldConfig.spawnMinDistanceFromPlayerSpawn,
        });
        for (let index = 0; index < worldConfig.zoneCount[ZoneType.town]; index++) {
            this.zones.set(this.getZoneRandomChunk(ZoneType.town, index), ZoneType.town);
        }
        this.zones.set(this.getChunk(worldConfig.hub.x, worldConfig.hub.y), ZoneType.hub);
    }

    getItemsForChunk(x: number, y: number): ItemLoadRequest[] {
        const zone = this.zones.get(this.getChunk(x, y));
        // The hub clears only its own circle, so the rest of its chunk keeps its ground cover.
        const isInZone = !!zone && zone !== ZoneType.hub;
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

    /** Inside the hub town, where no biome item grows. */
    isInHub(x: number, y: number) {
        const { hub } = worldConfig;
        return (x - hub.x) ** 2 + (y - hub.y) ** 2 < hub.radius ** 2;
    }
}
