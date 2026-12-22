import type { CharacterStats } from './character-stats.interface';

export class CharacterState {
    private currentHealth;
    private hasDied = false;
    private lastFireTime = 0;

    private readonly getStats: () => CharacterStats;

    /** The statistics are read at each use: they can change during a run. */
    constructor(getStats: () => CharacterStats) {
        this.getStats = getStats;
        this.currentHealth = this.maxHealth;
    }

    get maxHealth() {
        return this.getStats().health;
    }

    get health() {
        return Math.min(this.currentHealth, this.maxHealth);
    }

    get isDead() {
        return this.hasDied;
    }

    takeDamage(damage: number) {
        if (this.hasDied || damage <= 0) {
            return;
        }
        this.currentHealth = Math.max(0, this.health - damage);
        this.hasDied = this.currentHealth === 0;
    }

    heal(health: number) {
        if (!this.hasDied && health > 0) {
            this.currentHealth = Math.min(this.maxHealth, this.health + health);
        }
    }

    die() {
        this.hasDied = true;
    }

    canFire(now: number, canFire = true): boolean {
        if (this.hasDied || now - this.lastFireTime <= 1000 / this.getStats().fireRate || !canFire) {
            return false;
        }
        this.lastFireTime = now;
        return true;
    }
}
