import { distance2D, type Point2D } from '../../math/geometry';
import { Random } from '../../math/random';
import { getEnemyScale } from '../enemies/enemy';
import type { EnemyDeath, EnemySystem } from '../enemies/enemy-system';
import { EnemyTypes } from '../enemies/enemy-types';
import type { ChunkSpace } from './chunk-space';
import { createEncounter, type EncounterEnemy } from './encounters';
import type { Place, PlaceKind, PlaceState } from './place.interface';
import { regionRules } from './regions';
import { worldConfig } from './world-config';

/** Farthest from the center of its place an enemy appears. Elsewhere, and in towns, anywhere in the chunk. */
const spawnRadius: Partial<Record<PlaceKind, number>> = { camp: 50, hamlet: 65 };
/** Two enemies of a place never appear closer than this. */
const minSpacing = 18;
/** Positions tried for each enemy; the first half also keeps big bodies from overlapping. */
const positionAttempts = 200;
/** Free space kept around an enemy that appears, beside its body. */
const spawnMargin = 2;
/** Free space around a reward, and how far from the center it is searched. */
const reward = { radius: 12, step: 10, maxDistance: 200, turns: 12 };

interface PlacedEnemy extends EncounterEnemy {
    readonly radius: number;
    /** Kept from the first load, so that a place looks the same when it loads again. */
    position: Point2D | null;
}

interface Encounter {
    readonly place: Place;
    /** Enemies still alive, by slot. */
    readonly enemies: Map<string, PlacedEnemy>;
    isCleared: boolean;
    rewardPosition: Point2D | null;
}

/** Fills the places with their enemies, and follows each one until its last enemy dies. */
export class EncounterSystem {
    private readonly encounters = new Map<string, Encounter>();
    private readonly stopListening: () => void;

    constructor(
        places: readonly Place[],
        private readonly enemySystem: EnemySystem,
        private readonly onPlaceCleared: (place: PlaceState) => void,
    ) {
        for (const place of places) {
            const enemies = createEncounter(place).map(enemy => {
                const radius = EnemyTypes[enemy.type].hitRadius * getEnemyScale(enemy.isElite);
                return { ...enemy, radius, position: null };
            });
            this.encounters.set(place.chunk, {
                place,
                enemies: new Map(enemies.map(enemy => [enemy.slot, enemy])),
                isCleared: false,
                rewardPosition: null,
            });
        }
        this.stopListening = enemySystem.onEnemyDeath(death => this.recordDeath(death));
    }

    /** The state of every place of the world. */
    getPlaces(): PlaceState[] {
        return [...this.encounters.values()].map(encounter => this.getState(encounter));
    }

    /** The boss is dead. */
    clearLair() {
        for (const encounter of this.encounters.values()) {
            if (encounter.place.kind === 'lair') {
                this.checkCleared(encounter);
            }
        }
    }

    /** Fills the place of a loaded chunk. Returns false when the chunk holds no place. */
    loadChunk(chunk: string, space: ChunkSpace): boolean {
        const encounter = this.encounters.get(chunk);
        if (!encounter) {
            return false;
        }
        encounter.rewardPosition ??= this.findRewardPosition(encounter.place, space);
        const hadEnemies = encounter.enemies.size > 0;
        // The biggest first: they are the hardest to place.
        for (const enemy of [...encounter.enemies.values()].sort((first, second) => second.radius - first.radius)) {
            // Without any room, an enemy must not keep its place from being cleared.
            if (!this.spawn(encounter, enemy, space)) {
                encounter.enemies.delete(enemy.slot);
            }
        }
        if (hadEnemies) {
            this.checkCleared(encounter);
        }
        return true;
    }

    dispose() {
        this.stopListening();
    }

    private spawn({ place, enemies }: Encounter, enemy: PlacedEnemy, space: ChunkSpace): boolean {
        const { healthMultiplier, projectileSpeedMultiplier } = regionRules[place.region];
        const others = [...enemies.values()].filter(other => other !== enemy);
        for (let attempt = 0; attempt < positionAttempts; attempt++) {
            const known = enemy.position;
            const position = known ?? this.drawPosition(place, `${place.chunk}${enemy.slot}/${attempt}`);
            const areBodiesApart = attempt < positionAttempts / 2;
            const isFree = known !== null || space.isFree(position, enemy.radius + spawnMargin) && others.every(other => !other.position
                || distance2D(position, other.position) >= Math.max(minSpacing, areBodiesApart ? enemy.radius + other.radius : 0));
            enemy.position = null;
            if (isFree && this.enemySystem.spawnEnemy({
                type: enemy.type,
                isElite: enemy.isElite,
                position: { x: position.x, y: 0, z: position.y },
                chunk: place.chunk,
                slot: enemy.slot,
                groupId: place.chunk,
                healthMultiplier,
                projectileSpeedMultiplier,
            })) {
                enemy.position = position;
                return true;
            }
        }
        return false;
    }

    private drawPosition(place: Place, seed: string): Point2D {
        const radius = spawnRadius[place.kind];
        if (radius === undefined) {
            const half = worldConfig.chunkSize / 2;
            return {
                x: place.x + Random.randomRange(`${seed}x`, -half, half),
                y: place.y + Random.randomRange(`${seed}y`, -half, half),
            };
        }
        const angle = Random.randomRange(`${seed}angle`, 0, 2 * Math.PI);
        // The square root spreads the positions evenly over the disc.
        const distance = radius * Math.sqrt(Random.randomRange(`${seed}distance`, 0, 1));
        return { x: place.x + distance * Math.cos(angle), y: place.y + distance * Math.sin(angle) };
    }

    /** The free spot closest to the center: a town has a statue there. */
    private findRewardPosition({ x, y }: Place, space: ChunkSpace): Point2D {
        for (let distance = 0; distance <= reward.maxDistance; distance += reward.step) {
            for (let turn = 0; turn < (distance === 0 ? 1 : reward.turns); turn++) {
                // The first turn is the south of the center, on the camera side.
                const angle = turn * 2 * Math.PI / reward.turns;
                const spot = { x: x + distance * Math.sin(angle), y: y - distance * Math.cos(angle) };
                if (space.isFree(spot, reward.radius)) {
                    return spot;
                }
            }
        }
        return { x, y };
    }

    private recordDeath({ chunk, slot }: EnemyDeath) {
        const encounter = this.encounters.get(chunk);
        if (encounter?.enemies.delete(slot)) {
            this.checkCleared(encounter);
        }
    }

    private checkCleared(encounter: Encounter) {
        if (!encounter.isCleared && encounter.enemies.size === 0) {
            encounter.isCleared = true;
            this.onPlaceCleared(this.getState(encounter));
        }
    }

    private getState({ place, enemies, isCleared, rewardPosition }: Encounter): PlaceState {
        const status = place.isPeaceful ? 'peaceful' : isCleared ? 'cleared' : 'occupied';
        // The boss leads its own life.
        const bossCount = place.kind === 'lair' && !isCleared ? 1 : 0;
        return { ...place, status, remainingEnemies: enemies.size + bossCount, rewardPosition };
    }
}
