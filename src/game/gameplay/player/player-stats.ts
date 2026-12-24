import { playerConfig } from './player-config';
import type { PlayerStats, StatModifier } from './player-stats.interface';

/** Applies the fixed bonuses, then the multipliers, then the limits. */
export function computePlayerStats(base: Readonly<PlayerStats>, modifiers: readonly StatModifier[]): PlayerStats {
    const stats = { ...base };
    for (const { stat, add = 0 } of modifiers) {
        stats[stat] += add;
    }
    for (const { stat, multiply = 1 } of modifiers) {
        stats[stat] *= multiply;
    }
    const { limits } = playerConfig;
    stats.health = Math.min(limits.maxHealth, stats.health);
    stats.fireRate = Math.min(limits.maxFireRate, stats.fireRate);
    stats.firingSpeed = Math.min(limits.maxFiringSpeed, stats.firingSpeed);
    stats.rollCooldown = Math.max(limits.minRollCooldown, stats.rollCooldown);
    stats.projectileCount = Math.min(limits.maxProjectileCount, stats.projectileCount);
    stats.criticalChance = Math.min(limits.maxCriticalChance, stats.criticalChance);
    return stats;
}

/** Keeps the player's current statistics, computed again only when their modifiers change. */
export class PlayerStatSheet {
    private currentStats = computePlayerStats(playerConfig.stats, []);

    get current(): Readonly<PlayerStats> {
        return this.currentStats;
    }

    setModifiers(modifiers: readonly StatModifier[]) {
        this.currentStats = computePlayerStats(playerConfig.stats, modifiers);
    }
}
