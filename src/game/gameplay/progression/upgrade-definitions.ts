import type { StatModifier } from '../player/player-stats.interface';
import type { PlayerProfile, UpgradeId } from './player-profile.interface';

interface UpgradeDefinition {
    readonly maxLevel: number;
    /** For an effect that only comes every so many levels. */
    readonly levelsPerStep: number;
    /** Values shown by the interface, for a level: hearts for vitality, percentages for the others. */
    getEffect(level: number): UpgradeEffect;
    getModifiers(level: number): readonly StatModifier[];
}

/** Named values, for the text of the interface. */
export type UpgradeEffect = Readonly<Record<string, number>>;

/** Everything the interface shows about an upgrade. */
export interface UpgradeState {
    readonly id: UpgradeId;
    readonly level: number;
    readonly maxLevel: number;
    readonly effect: UpgradeEffect;
    /** Effect of the next level, or of the next step for an effect that comes by steps. Null at the maximum level. */
    readonly nextEffect: UpgradeEffect | null;
    /** Levels bought toward the next step, or null when each level counts. */
    readonly step: { readonly done: number, readonly total: number } | null;
    /** Crystals for the next level, or null at the maximum level. */
    readonly cost: number | null;
    readonly canPurchase: boolean;
}

const vitalityStep = { levels: 10, health: 5, hearts: 0.5 };

const countVitalitySteps = (level: number) => Math.floor(level / vitalityStep.levels);

/** What the wizard sells: many small lasting improvements. */
export const upgradeDefinitions: Readonly<Record<UpgradeId, UpgradeDefinition>> = {
    vitality: {
        maxLevel: 80,
        levelsPerStep: vitalityStep.levels,
        getEffect: level => ({ hearts: countVitalitySteps(level) * vitalityStep.hearts }),
        getModifiers: level => [{ stat: 'health', add: countVitalitySteps(level) * vitalityStep.health }],
    },
    power: {
        maxLevel: 50,
        levelsPerStep: 1,
        getEffect: level => ({ percent: level }),
        getModifiers: level => [{ stat: 'damage', multiply: 1 + level / 100 }],
    },
    haste: {
        maxLevel: 40,
        levelsPerStep: 1,
        getEffect: level => ({ percent: level * 0.5 }),
        getModifiers: level => [{ stat: 'speed', multiply: 1 + level * 0.5 / 100 }],
    },
    'rapid-fire': {
        maxLevel: 40,
        levelsPerStep: 1,
        getEffect: level => ({ percent: level * 0.75 }),
        getModifiers: level => [{ stat: 'fireRate', multiply: 1 + level * 0.75 / 100 }],
    },
    agility: {
        maxLevel: 40,
        levelsPerStep: 1,
        getEffect: level => ({ percent: level * 0.5 }),
        getModifiers: level => [{ stat: 'rollCooldown', multiply: 1 - level * 0.5 / 100 }],
    },
    fortune: {
        maxLevel: 50,
        levelsPerStep: 1,
        getEffect: level => ({ crystals: level, hearts: level * 0.5 }),
        getModifiers: level => [{ stat: 'crystalGain', add: level / 100 }, { stat: 'heartChance', multiply: 1 + level * 0.5 / 100 }],
    },
};

export function isUpgradeId(id: string): id is UpgradeId {
    return Object.hasOwn(upgradeDefinitions, id);
}

/** In the order of the shop. */
export const upgradeIds = Object.keys(upgradeDefinitions).filter(isUpgradeId);

/** Crystals to go from a level to the next one. */
export function getUpgradeCost(level: number): number {
    return 4 + 2 * level;
}

/** A saved level above the maximum counts as the maximum. */
function getLevel(profile: PlayerProfile, id: UpgradeId): number {
    return Math.min(profile.upgrades[id], upgradeDefinitions[id].maxLevel);
}

export function getUpgradeModifiers(profile: PlayerProfile): StatModifier[] {
    return upgradeIds.flatMap(id => upgradeDefinitions[id].getModifiers(getLevel(profile, id)));
}

export function getUpgradeState(profile: PlayerProfile, id: UpgradeId): UpgradeState {
    const { maxLevel, levelsPerStep, getEffect } = upgradeDefinitions[id];
    const level = getLevel(profile, id);
    const isAtMaximum = level >= maxLevel;
    const cost = isAtMaximum ? null : getUpgradeCost(level);
    const done = level % levelsPerStep;
    return {
        id,
        level,
        maxLevel,
        effect: getEffect(level),
        nextEffect: isAtMaximum ? null : getEffect(level - done + levelsPerStep),
        step: levelsPerStep > 1 ? { done: isAtMaximum ? levelsPerStep : done, total: levelsPerStep } : null,
        cost,
        canPurchase: cost !== null && profile.crystals >= cost,
    };
}

export function setUpgradeLevel(profile: PlayerProfile, id: UpgradeId, level: number): PlayerProfile {
    return { ...profile, upgrades: { ...profile.upgrades, [id]: Math.max(0, Math.min(upgradeDefinitions[id].maxLevel, level)) } };
}

/** The profile after the purchase of a level, or null when it is refused. */
export function purchaseUpgrade(profile: PlayerProfile, id: UpgradeId): PlayerProfile | null {
    const { level, cost, canPurchase } = getUpgradeState(profile, id);
    if (cost === null || !canPurchase) {
        return null;
    }
    return { ...setUpgradeLevel(profile, id, level + 1), crystals: profile.crystals - cost };
}
