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
        },
    };

    static zones: { [key in ZoneType]: Zone } = {
        [ZoneType.town]: {
            ground: 'ground',
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: 0, z: 0 },
                },
                {
                    asset: 'plazaGround',
                    chunkPlacement: { x: 0, y: 0, z: 0 },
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
        },
        // The starting town: a small fixed ring of houses around the plaza, open to the south (the player spawn) and to the east (the world).
        [ZoneType.hub]: {
            ground: 'ground',
            clearingRadius: worldConfig.hub.radius,
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: 0, z: 0 },
                },
                {
                    asset: 'plazaGround',
                    chunkPlacement: { x: 0, y: 0, z: 0 },
                },
                // Its front to the south, where the player starts.
                { asset: 'bell', chunkPlacement: { x: 0, y: 0, z: 0, rotation: Math.PI } },
                { asset: 'house', chunkPlacement: aroundPlaza(0, 165, hubHouse.large) },
                { asset: 'house', chunkPlacement: aroundPlaza(40, 165, hubHouse.narrow) },
                { asset: 'house', chunkPlacement: aroundPlaza(68, 165, hubHouse.small) },
                { asset: 'house', chunkPlacement: aroundPlaza(138, 165, hubHouse.small) },
                { asset: 'house', chunkPlacement: aroundPlaza(-135, 165, hubHouse.small) },
                { asset: 'house', chunkPlacement: aroundPlaza(-90, 165, hubHouse.narrow) },
                // In the north half: the camera looks north, so a tower further south would hide whoever stands behind it.
                { asset: 'tower', chunkPlacement: aroundPlaza(-45, 170) },
                { asset: 'cauldron', chunkPlacement: aroundPlaza(-75, 95) },
                { asset: 'anvil', chunkPlacement: aroundPlaza(70, 105) },
                { asset: 'telescope', chunkPlacement: aroundPlaza(-50, 118) },
            ],
        },
        // A few houses around a small clearing, on a main road or at the end of a branch; houses that would block a road are left out.
        [ZoneType.hamlet]: {
            ground: 'ground',
            clearingRadius: worldConfig.sites.hamletRadius,
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: 0, z: 0 },
                },
                {
                    asset: 'house',
                    ringPlacement: { radius: 90, count: { min: 4, max: 6 } },
                },
            ],
        },
        // The clearing of the boss: dark earth in a circle of spiky rocks, open to the west, where the roads come in.
        [ZoneType.lair]: {
            ground: 'ground',
            clearingRadius: worldConfig.lair.radius,
            items: [
                {
                    asset: 'ground',
                    chunkPlacement: { x: 0, y: 0, z: 0 },
                },
                {
                    asset: 'spikeRock',
                    ringPlacement: { radius: 200, count: { min: 32, max: 36 }, sizeRatio: 0.3, hasRandomRotation: true, opening: { angle: -90, width: 40 } },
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
                    chunkPlacement: { x: 0, y: 0, z: 0 },
                },
                {
                    asset: 'rock',
                    ringPlacement: { radius: 65, count: { min: 6, max: 9 }, sizeRatio: 0.4 },
                },
            ],
        },
    };

}
