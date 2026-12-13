import { Biome, BiomeType, Zone, ZoneType } from './world-types';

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
    };

}
