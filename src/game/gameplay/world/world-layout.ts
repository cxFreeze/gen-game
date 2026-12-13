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
    private readonly spawn: { playerInitX: number; playerInitY: number };

    constructor(spawn: { playerInitX: number; playerInitY: number }) {
        super({
            x: spawn.playerInitX,
            y: spawn.playerInitY,
            minDistance: worldConfig.spawnMinDistanceFromPlayerSpawn,
        });
        this.spawn = { ...spawn };
        for (let index = 0; index < worldConfig.zoneCount[ZoneType.town]; index++) {
            this.zones.set(this.getZoneRandomChunk(ZoneType.town, index), ZoneType.town);
        }
    }

    getItemsForChunk(x: number, y: number): ItemLoadRequest[] {
        const zone = this.zones.get(this.getChunk(x, y));
        const biomeItems: ItemLoadRequest[] = Biomes.biomes[BiomeType.forest].items.map(item => ({ kind: 'biome', item, isInZone: !!zone }));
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

    isInSpawnClearance(x: number, y: number) {
        return Math.abs(x - this.spawn.playerInitX) < worldConfig.spawnNoDrawZone
            && Math.abs(y - this.spawn.playerInitY) < worldConfig.spawnNoDrawZone;
    }
}
