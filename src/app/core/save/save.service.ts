import { computed, Service, signal } from '@angular/core';
import { createPlayerProfile, type PlayerProfile } from '../game-runtime/game-runtime.service';
import { isRecord, readStoredObject, writeStoredObject } from './local-storage';

const saveKey = 'gen-game.save';

function readCount(value: unknown, fallback: number, min = 0): number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= min ? value : fallback;
}

/** Keeps every valid field of a stored profile and gives the others their starting value. */
function readProfile(data: Record<string, unknown> | null): PlayerProfile {
    const fresh = createPlayerProfile();
    // Migrations of older versions go here, before the fields are read.
    if (data?.['version'] !== fresh.version) {
        return fresh;
    }
    const upgrades = isRecord(data['upgrades']) ? data['upgrades'] : {};
    const bestTime = data['bestVictoryTimeMs'];
    return {
        version: fresh.version,
        crystals: readCount(data['crystals'], fresh.crystals),
        upgrades: {
            vitality: readCount(upgrades['vitality'], 0),
            power: readCount(upgrades['power'], 0),
            haste: readCount(upgrades['haste'], 0),
            'rapid-fire': readCount(upgrades['rapid-fire'], 0),
            agility: readCount(upgrades['agility'], 0),
            fortune: readCount(upgrades['fortune'], 0),
        },
        hasSeenIntro: data['hasSeenIntro'] === true,
        day: readCount(data['day'], fresh.day, 1),
        victories: readCount(data['victories'], fresh.victories),
        bestVictoryTimeMs: typeof bestTime === 'number' && bestTime >= 0 ? bestTime : null,
        totalEnemiesDefeated: readCount(data['totalEnemiesDefeated'], fresh.totalEnemiesDefeated),
    };
}

/** Owns the saved profile. It stays in memory too, so runs follow each other without storage. */
@Service()
export class SaveService {
    private readonly currentProfile = signal(readProfile(readStoredObject(saveKey)));
    readonly profile = this.currentProfile.asReadonly();
    /** Something would be lost by a reset. */
    readonly hasProgress = computed(() => {
        const { crystals, upgrades, hasSeenIntro, day, victories, totalEnemiesDefeated } = this.profile();
        return hasSeenIntro || day > 1 || [crystals, victories, totalEnemiesDefeated, ...Object.values(upgrades)].some(count => count > 0);
    });

    save(profile: PlayerProfile) {
        this.currentProfile.set(profile);
        writeStoredObject(saveKey, profile);
    }

    /** The settings, saved apart, stay. */
    reset() {
        this.save(createPlayerProfile());
    }
}
