export type UpgradeId = 'vitality' | 'power' | 'haste' | 'rapid-fire' | 'agility' | 'fortune';

/** Lasting progression, saved between runs. Nothing from inside a run is kept here. */
export interface PlayerProfile {
    readonly version: 1;
    readonly crystals: number;
    readonly upgrades: Readonly<Record<UpgradeId, number>>;
    readonly hasSeenIntro: boolean;
    readonly day: number;
    readonly victories: number;
    readonly bestVictoryTimeMs: number | null;
    readonly totalEnemiesDefeated: number;
}
