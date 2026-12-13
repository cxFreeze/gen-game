import { directionFromAngle } from './compass';
import { worldConfig } from './world-config';
import { Biome, BiomeType, type FixedPlacement, Zone, ZoneType } from './world-types';

/** Hub house variants, in catalog order. */
const hubHouse = { large: 0, small: 1, narrow: 2 } as const;

/** A spot on a circle around the hub plaza, the model front (its door) facing the plaza; see `directionFromAngle` for angles. */
function aroundPlaza(angle: number, radius: number, variant = 0): FixedPlacement {
    const direction = directionFromAngle(angle);
    const x = radius * direction.x;
    const y = radius * direction.y;
    return { x, y, z: 0, rotation: Math.atan2(-x, -y), variant };
}

export class Biomes {

    static biomes: { [key in BiomeType]: Biome } = {
        [BiomeType.forest]: {
            ground: 'ground',
            items: [
                {
                    asset: 'tree',
                    drawCount: 40,
                    boostDrawCount: 150,
                    boostDrawCountRate: 0.2,
                    placement: { safeZone: 50, displacementRatio: 0.2, sizeRatio: 0.4, maxVerticalDisplacement: 0.1 },
                },
                {
                    asset: 'rock',
                    drawCount: 10,
                    placement: { safeZone: 20, displacementRatio: 0.2, sizeRatio: 0.4, maxVerticalDisplacement: 0.3 },
                },
                {
                    asset: 'grass',
                    drawCount: 280,
                    placement: { safeZone: 10, displacementRatio: 0.2, sizeRatio: 0.3 },
                    isGroundCover: true,
                },
                {
                    asset: 'flower',
                    drawCount: 4,
                    placement: { safeZone: 25, displacementRatio: 0.2, sizeRatio: 0.3 },
                },
            ],
            enemySpawns: [{
                enemy: 'blob',
                spawnRate: 0.2,
            }],
        },
    };

    static zones: { [key in ZoneType]: Zone } = {
        [ZoneType.town]: {
            ground: 'ground',
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: -250, z: 250 },
                },
                {
                    asset: 'plazaGround',
                    chunkPlacement: { x: 0, y: -60, z: 60.01 },
                },
                {
                    asset: 'center',
                    chunkPlacement: { x: 0, y: 0, z: 0 },
                },
                {
                    asset: 'tower',
                    drawCount: 2,
                    placement: { safeZone: 500, displacementRatio: 0.8, sizeRatio: 0.1 },
                },
                {
                    asset: 'house',
                    drawCount: 125,
                    placement: { safeZone: 80, displacementRatio: 0.3, sizeRatio: 0.2 },
                },
            ],
            enemySpawns: [{
                enemy: 'blob',
                spawnRate: 4,
            }],
        },
        // The starting town: a small fixed ring of houses around the plaza, open to the south (the player spawn) and to the east (the world).
        [ZoneType.hub]: {
            ground: 'ground',
            clearingRadius: worldConfig.hub.radius,
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: -worldConfig.hub.radius, z: worldConfig.hub.radius },
                },
                {
                    asset: 'plazaGround',
                    chunkPlacement: { x: 0, y: -60, z: 60.01 },
                },
                {
                    asset: 'center',
                    chunkPlacement: { x: 0, y: 0, z: 0, variant: 0 },
                },
                { asset: 'house', chunkPlacement: aroundPlaza(0, 115, hubHouse.large) },
                { asset: 'house', chunkPlacement: aroundPlaza(-65, 125, hubHouse.small) },
                { asset: 'house', chunkPlacement: aroundPlaza(60, 120, hubHouse.narrow) },
                { asset: 'house', chunkPlacement: aroundPlaza(-110, 120, hubHouse.narrow) },
                { asset: 'house', chunkPlacement: aroundPlaza(140, 125, hubHouse.small) },
                { asset: 'tower', chunkPlacement: aroundPlaza(-150, 125) },
            ],
        },
        // A few houses around a small clearing, on a main road or at the end of a branch; houses that would block a road are left out.
        [ZoneType.hamlet]: {
            ground: 'ground',
            clearingRadius: worldConfig.sites.hamletRadius,
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: -worldConfig.sites.hamletRadius, z: worldConfig.sites.hamletRadius },
                },
                {
                    asset: 'house',
                    ringPlacement: { radius: 90, count: { min: 4, max: 6 } },
                },
            ],
        },
        // A bare dirt clearing ringed with rocks, crowded with monsters.
        [ZoneType.camp]: {
            ground: 'ground',
            clearingRadius: worldConfig.sites.campRadius,
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: -worldConfig.sites.campRadius, z: worldConfig.sites.campRadius },
                },
                {
                    asset: 'rock',
                    ringPlacement: { radius: 65, count: { min: 6, max: 9 }, sizeRatio: 0.4 },
                },
            ],
            enemySpawns: [{
                enemy: 'blob',
                spawnRate: 3,
            }],
        },
    };

}
