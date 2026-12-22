import type { WorldLayout } from './world-layout';
import { ChunkPopulator } from './chunk-populator';
import { Biomes } from './biomes';
import type { ChunkSpace } from './chunk-space';
import type { EncounterSystem } from './encounter-system';
import { drawForestEnemy } from './encounters';
import type { Place } from './place.interface';
import { getRegion, regionRules } from './regions';
import { worldConfig } from './world-config';
import { isEnemySpawnAllowed } from './safe-zone';
import { distance2D, type Point2D } from '../../math/geometry';
import { Random } from '../../math/random';
import type { Position } from '../../math/position';
import type { EnemySystem } from '../enemies/enemy-system';
import { EnemyTypes } from '../enemies/enemy-types';
import type { GameView } from '../game-view.interface';

/** Positions tried for each forest enemy. */
const spawnAttempts = 100;
const spawnMargin = 2;
/** The enemies of a forest group appear within this distance of its center. */
const groupRadius = 30;
/** Free space around a character put at the edge of a place, and how far it stands beyond that edge. */
const placeEdge = { clearance: 14, margin: 25, turns: 24 };

export interface ChunkListener {
    /** The items and the enemies of the chunk are in place. */
    onChunkLoaded(chunk: string): void;
    onChunkUnloaded(chunk: string): void;
}

export class World {
    private readonly loadedChunks = new Set<string>();
    private wantedChunks = new Set<string>();
    private pendingChunks: Array<{ chunk: string; shouldLoad: boolean }> = [];
    private chunkDelay = 0;
    private currentChunk: string | undefined;
    private isDisposed = false;
    private readonly populator: ChunkPopulator;

    constructor(
        private readonly layout: WorldLayout,
        private readonly view: GameView,
        private readonly enemies: EnemySystem,
        private readonly encounters: EncounterSystem,
        private readonly listener?: ChunkListener,
    ) {
        view.initializeWorld(layout);
        this.populator = new ChunkPopulator(layout, view.worldAssetShapes);
    }

    /** Lone enemies and small groups, drawn from the region of the chunk. */
    private spawnForestEnemies(chunk: string, space: ChunkSpace) {
        const [x, y] = chunk.split('/').map(Number);
        const region = getRegion(x);
        const count = this.layout.getSpawnNumber(regionRules[region].forest.drawsPerChunk, 'forest', x, y);
        for (let draw = 0; draw < count; draw++) {
            const seed = `forest${chunk}/${draw}`;
            const { enemy, groupSize = 1 } = drawForestEnemy(region, seed);
            const { healthMultiplier, projectileSpeedMultiplier } = regionRules[region];
            const radius = EnemyTypes[enemy].hitRadius;
            const members: Point2D[] = [];
            for (let attempt = 0; attempt < spawnAttempts * groupSize && members.length < groupSize; attempt++) {
                const position = members.length === 0
                    ? this.layout.getRandomPositionInChunk(x, y, seed, attempt)
                    : this.drawPositionAround(members[0], `${seed}/${attempt}`);
                if (!isEnemySpawnAllowed(position)) {
                    // The areas without enemies stay empty, instead of pushing their enemies around them.
                    break;
                }
                if (space.isFree(position, radius + spawnMargin)
                    && members.every(member => distance2D(member, position) >= 2 * radius + spawnMargin)
                    && this.enemies.spawnEnemy({
                        type: enemy,
                        position: { x: position.x, y: 0, z: position.y },
                        chunk,
                        slot: `forest/${draw}/${members.length}`,
                        groupId: groupSize > 1 ? `${chunk}/${draw}` : null,
                        healthMultiplier,
                        projectileSpeedMultiplier,
                    })) {
                    members.push(position);
                }
            }
        }
    }

    private drawPositionAround({ x, y }: Point2D, seed: string): Point2D {
        return {
            x: x + Random.randomRange(`${seed}x`, -groupRadius, groupRadius),
            y: y + Random.randomRange(`${seed}y`, -groupRadius, groupRadius),
        };
    }

    /** A free spot just outside a place, on the village side when there is one. For the debug commands. */
    findPlaceEdge(place: Place): Point2D {
        const zone = this.layout.getZoneForChunk(place.chunk);
        const radius = (zone && Biomes.zones[zone].clearingRadius) ?? worldConfig.chunkSize / 2;
        const distance = radius + placeEdge.margin;
        const spots = Array.from({ length: placeEdge.turns }, (_, index) => {
            // From the village side (+x), one step further on each side in turn.
            const angle = (index % 2 === 0 ? 1 : -1) * Math.ceil(index / 2) * 2 * Math.PI / placeEdge.turns;
            return { x: place.x + distance * Math.cos(angle), y: place.y + distance * Math.sin(angle) };
        }).filter(spot => this.layout.isInWorldBounds(spot.x, spot.y));
        return spots.find(spot => {
            const [x, y] = this.layout.getChunk(spot.x, spot.y).split('/').map(Number);
            return this.populator.populate(x, y).space.isFree(spot, placeEdge.clearance);
        }) ?? spots[0];
    }

    update(position: Position, deltaTime: number) {
        if (this.isDisposed) {
            return;
        }
        const chunk = this.layout.getChunk(position.x, position.z);
        if (chunk !== this.currentChunk) {
            this.queueChunks(chunk);
        }
        if (this.pendingChunks.length === 0) {
            return;
        }
        this.chunkDelay -= deltaTime;
        while (this.chunkDelay <= 0) {
            const next = this.pendingChunks.shift();
            if (!next) {
                break;
            }
            if (next.shouldLoad) {
                this.loadedChunks.add(next.chunk);
                const [x, y] = next.chunk.split('/').map(Number);
                const { items, space } = this.populator.populate(x, y);
                this.view.loadChunk(next.chunk, items);
                if (!this.encounters.loadChunk(next.chunk, space) && this.layout.isInWorldBounds(x, y)) {
                    this.spawnForestEnemies(next.chunk, space);
                }
                this.listener?.onChunkLoaded(next.chunk);
            }
            else {
                this.unloadChunk(next.chunk);
            }
            this.chunkDelay += 100;
        }
    }

    private queueChunks(chunk: string) {
        this.currentChunk = chunk;
        this.wantedChunks = new Set(this.layout.getChunksToLoad(chunk));
        this.pendingChunks = [];
        this.chunkDelay = 0;
        for (const loaded of this.loadedChunks) {
            if (!this.wantedChunks.has(loaded)) {
                this.pendingChunks.push({ chunk: loaded, shouldLoad: false });
            }
        }
        for (const next of this.wantedChunks) {
            if (!this.loadedChunks.has(next)) {
                this.pendingChunks.push({ chunk: next, shouldLoad: true });
            }
        }
    }

    private unloadChunk(chunk: string) {
        this.view.unloadChunk(chunk, () => {
            this.loadedChunks.delete(chunk);
            this.enemies.deleteEnemyChunk(chunk);
            this.listener?.onChunkUnloaded(chunk);
        }, () => !this.isDisposed && !this.wantedChunks.has(chunk));
    }

    dispose() {
        this.isDisposed = true;
        this.pendingChunks = [];
        this.loadedChunks.clear();
        this.wantedChunks.clear();
    }
}
