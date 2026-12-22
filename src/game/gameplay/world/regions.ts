import type { EnemyAsset } from './asset-types.interface';
import { worldConfig } from './world-config';

/** 1 is the edge of the woods, around the village; 3 is the land around the lair. */
export type Region = 1 | 2 | 3;

export interface ForestDraw {
    readonly enemy: EnemyAsset;
    /** Relative chance of this draw. */
    readonly weight: number;
    /** Enemies that appear together; 1 by default. */
    readonly groupSize?: number;
}

interface RegionRules {
    readonly healthMultiplier: number;
    readonly projectileSpeedMultiplier: number;
    /** Lone enemies and small groups of the forest: average number of draws per chunk. */
    readonly forest: { readonly drawsPerChunk: number, readonly draws: readonly ForestDraw[] };
}

/** Progress at which the regions 2 and 3 start. */
const regionStarts = { second: 0.3, third: 0.65 };

export const regionRules: Readonly<Record<Region, RegionRules>> = {
    1: {
        healthMultiplier: 1,
        projectileSpeedMultiplier: 1,
        forest: {
            drawsPerChunk: 0.35,
            draws: [{ enemy: 'blob', weight: 70 }, { enemy: 'hopper', weight: 30, groupSize: 3 }],
        },
    },
    2: {
        healthMultiplier: 1.4,
        projectileSpeedMultiplier: 1,
        forest: {
            drawsPerChunk: 0.5,
            draws: [
                { enemy: 'blob', weight: 40 },
                { enemy: 'hopper', weight: 25, groupSize: 3 },
                { enemy: 'spitter', weight: 20 },
                { enemy: 'lancer', weight: 15 },
            ],
        },
    },
    3: {
        healthMultiplier: 1.9,
        projectileSpeedMultiplier: 1.15,
        forest: {
            drawsPerChunk: 0.7,
            draws: [
                { enemy: 'spitter', weight: 30 },
                { enemy: 'hopper', weight: 25, groupSize: 3 },
                { enemy: 'lancer', weight: 20 },
                { enemy: 'spiker', weight: 15 },
                { enemy: 'brute', weight: 10 },
            ],
        },
    },
};

/** From 0 at the village to 1 at the lair, along the length of the world. */
export function getProgress(x: number): number {
    const { hub, lair } = worldConfig;
    return Math.max(0, Math.min(1, (hub.x - x) / (hub.x - lair.x)));
}

export function getRegion(x: number): Region {
    const progress = getProgress(x);
    if (progress < regionStarts.second) {
        return 1;
    }
    return progress < regionStarts.third ? 2 : 3;
}
