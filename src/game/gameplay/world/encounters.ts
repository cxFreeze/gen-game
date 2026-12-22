import { Random } from '../../math/random';
import type { EnemyAsset } from './asset-types.interface';
import type { Place } from './place.interface';
import { regionRules, type Region } from './regions';

export interface EncounterEnemy {
    /** Same enemy every time its place loads. */
    readonly slot: string;
    readonly type: EnemyAsset;
    readonly isElite: boolean;
}

interface Range {
    readonly min: number;
    readonly max: number;
}

type EnemyCounts = Readonly<Partial<Record<EnemyAsset, number>>>;

/** A fixed group, plus a few enemies of one type. */
interface EncounterModel {
    readonly enemies: EnemyCounts;
    readonly extra?: Range & { readonly enemy: EnemyAsset };
}

/** Camps and occupied hamlets share the same models. */
const groupModels: Readonly<Record<Region, readonly EncounterModel[]>> = {
    1: [
        // Patrol, nest, guard.
        { enemies: { blob: 3, hopper: 1 }, extra: { enemy: 'hopper', min: 0, max: 1 } },
        { enemies: { hopper: 5 } },
        { enemies: { blob: 4 } },
    ],
    2: [
        // Battery, nest, outpost.
        { enemies: { spiker: 1, lancer: 2, blob: 2 }, extra: { enemy: 'blob', min: 1, max: 2 } },
        { enemies: { hopper: 5, spitter: 1 }, extra: { enemy: 'hopper', min: 0, max: 1 } },
        { enemies: { spitter: 2, blob: 2, hopper: 2 }, extra: { enemy: 'blob', min: 0, max: 1 } },
    ],
    3: [
        // Fortress, heavy battery, pack.
        { enemies: { brute: 1, spitter: 2, blob: 3 }, extra: { enemy: 'blob', min: 1, max: 3 } },
        { enemies: { spiker: 2, lancer: 2, hopper: 2 }, extra: { enemy: 'hopper', min: 1, max: 3 } },
        { enemies: { brute: 1, hopper: 6 }, extra: { enemy: 'hopper', min: 0, max: 2 } },
    ],
};

const groupEliteChance: Readonly<Record<Region, number>> = { 1: 0, 2: 0, 3: 0.3 };

/** Towns always hold one elite. Beside the fixed enemies, the others are drawn like those of the forest. */
const townModels: Readonly<Record<Region, { readonly count: Range, readonly enemies: EnemyCounts }>> = {
    // Towns never stand in the first region.
    1: { count: { min: 12, max: 14 }, enemies: {} },
    2: { count: { min: 12, max: 14 }, enemies: {} },
    3: { count: { min: 14, max: 16 }, enemies: { brute: 2 } },
};

/** The enemies of a place, always the same for a given world seed. */
export function createEncounter({ kind, chunk, region, isPeaceful }: Place): EncounterEnemy[] {
    if (isPeaceful || kind === 'village' || kind === 'lair') {
        return [];
    }
    const seed = `encounter${chunk}`;
    const isTown = kind === 'town';
    const types = isTown ? createTownTypes(region, seed) : createGroupTypes(region, seed);
    const hasElite = isTown || Random.randomBool(`${seed}hasElite`, groupEliteChance[region]);
    // An elite brute would be half as tough as the boss.
    const candidates = types.map((_, index) => index).filter(index => types[index] !== 'brute');
    const elite = hasElite ? candidates[Random.pickIndex(`${seed}elite`, candidates.length)] : undefined;
    return types.map((type, index) => ({ slot: `encounter/${index}`, type, isElite: index === elite }));
}

function createGroupTypes(region: Region, seed: string): EnemyAsset[] {
    const models = groupModels[region];
    const { enemies, extra } = models[Random.pickIndex(`${seed}model`, models.length)];
    const types = listTypes(enemies);
    return extra ? [...types, ...Array.from({ length: pickCount(extra, seed) }, () => extra.enemy)] : types;
}

function createTownTypes(region: Region, seed: string): EnemyAsset[] {
    const { count, enemies } = townModels[region];
    const fixed = listTypes(enemies);
    const others = Array.from({ length: pickCount(count, seed) - fixed.length }, (_, index) =>
        drawForestEnemy(region, `${seed}type${index}`, enemies).enemy);
    return [...fixed, ...others];
}

/** Draws from the forest table of a region, without the excluded types. */
export function drawForestEnemy(region: Region, seed: string, excluded: EnemyCounts = {}) {
    const draws = regionRules[region].forest.draws.filter(({ enemy }) => !excluded[enemy]);
    let remaining = Random.randomRange(seed, 0, draws.reduce((total, { weight }) => total + weight, 0));
    return draws.find(({ weight }) => (remaining -= weight) < 0) ?? draws[draws.length - 1];
}

function listTypes(enemies: EnemyCounts): EnemyAsset[] {
    const types: EnemyAsset[] = ['brute', 'spiker', 'lancer', 'spitter', 'blob', 'hopper'];
    return types.flatMap(type => Array.from({ length: enemies[type] ?? 0 }, () => type));
}

function pickCount({ min, max }: Range, seed: string): number {
    return min + Random.pickIndex(`${seed}count`, max - min + 1);
}
