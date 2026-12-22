import type { PlayerProfile } from './player-profile.interface';

/** The profile of a player who has never played. */
export function createPlayerProfile(): PlayerProfile {
    return {
        version: 1,
        crystals: 0,
        upgrades: { vitality: 0, power: 0, haste: 0, 'rapid-fire': 0, agility: 0, fortune: 0 },
        hasSeenIntro: false,
        day: 1,
        victories: 0,
        bestVictoryTimeMs: null,
        totalEnemiesDefeated: 0,
    };
}
