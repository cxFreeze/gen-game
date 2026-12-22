import type { PlayerProfile } from '../progression/player-profile.interface';
import type { RunSnapshot, RunStats } from '../ui/ui-snapshot.interface';

type RunOutcome = Exclude<RunSnapshot['status'], 'playing'>;

/** A hidden tab stops the frames: the next one brings all the time away, which is not play. */
const maxFrameTime = 1000;

/** Follows a run from the village to its death, its victory or its abandonment, and counts what happens in it. */
export class RunState {
    private time = 0;
    private enemiesDefeated = 0;
    private placesCleared = 0;
    private crystalsEarned = 0;
    private outcome: RunOutcome | null = null;
    /** Milliseconds between the end of the run and its announcement. */
    private endDelay = 0;

    constructor(private readonly day: number) {}

    /** `playing` until the end is announced. */
    get status(): RunSnapshot['status'] {
        return this.outcome && this.endDelay <= 0 ? this.outcome : 'playing';
    }

    /** The world is on screen: the time starts now. */
    start() {
        this.time = 0;
    }

    /** Not called during a pause. */
    update(deltaTime: number) {
        if (this.outcome) {
            this.endDelay -= deltaTime;
        }
        else {
            this.time += Math.min(deltaTime, maxFrameTime);
        }
    }

    recordEnemyDefeated() {
        if (!this.outcome) {
            this.enemiesDefeated++;
        }
    }

    recordPlaceCleared() {
        if (!this.outcome) {
            this.placesCleared++;
        }
    }

    /** Counts after the end too: the crystals of the boss chest are still on their way. */
    recordCrystals(amount: number) {
        this.crystalsEarned += amount;
    }

    /** Returns the profile of the next day. Only the first end of a run counts: afterwards, the profile comes back as it is. */
    end(outcome: RunOutcome, delay: number, profile: PlayerProfile): PlayerProfile {
        if (this.outcome) {
            return profile;
        }
        this.outcome = outcome;
        this.endDelay = delay;
        const { duration, enemiesDefeated } = this.getStats();
        const nextProfile = {
            ...profile,
            day: profile.day + 1,
            totalEnemiesDefeated: profile.totalEnemiesDefeated + enemiesDefeated,
        };
        return outcome === 'victory' ? {
            ...nextProfile,
            victories: profile.victories + 1,
            bestVictoryTimeMs: Math.min(duration, profile.bestVictoryTimeMs ?? duration),
        } : nextProfile;
    }

    getStats(): RunStats {
        const { day, enemiesDefeated, placesCleared, crystalsEarned } = this;
        return { day, duration: Math.round(this.time), enemiesDefeated, placesCleared, crystalsEarned };
    }
}
