import { playerConfig } from './player-config';

const config = playerConfig.shield;

/** Points that absorb damage before health: some come back by themselves, the temporary ones do not. */
export class Shield {
    private temporaryPoints = 0;
    private regeneratedPoints = 0;
    private timeBeforeRegeneration = 0;

    get points() {
        return this.temporaryPoints + this.regeneratedPoints;
    }

    addTemporaryPoints(points: number) {
        if (points > 0) {
            this.temporaryPoints = Math.min(config.maxTemporaryPoints, this.temporaryPoints + points);
        }
    }

    /** Absorbs what it can, starting with the points that come back, and returns the damage left for health. */
    absorb(damage: number): number {
        this.timeBeforeRegeneration = config.regenerationDelay;
        const absorbedByRegenerated = Math.min(this.regeneratedPoints, damage);
        const absorbedByTemporary = Math.min(this.temporaryPoints, damage - absorbedByRegenerated);
        this.regeneratedPoints -= absorbedByRegenerated;
        this.temporaryPoints -= absorbedByTemporary;
        return damage - absorbedByRegenerated - absorbedByTemporary;
    }

    update(deltaTime: number, capacity: number) {
        this.regeneratedPoints = Math.min(this.regeneratedPoints, capacity);
        this.timeBeforeRegeneration -= deltaTime;
        while (this.timeBeforeRegeneration <= 0 && this.regeneratedPoints < capacity) {
            this.regeneratedPoints = Math.min(capacity, this.regeneratedPoints + config.regenerationPoints);
            this.timeBeforeRegeneration += config.regenerationInterval;
        }
        this.timeBeforeRegeneration = Math.max(0, this.timeBeforeRegeneration);
    }
}
