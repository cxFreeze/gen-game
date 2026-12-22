import { playerConfig } from './player-config';

const { distance: rollDistance, duration: rollDuration, invulnerability } = playerConfig.roll;

/** State of the roll: its locked direction, its duration, its invulnerability and its cooldown. */
export class Roll {
    private lockedDirection = 0;
    private remainingTime = 0;
    private remainingInvulnerability = 0;
    private remainingCooldown = 0;
    private lastCooldown = 0;

    get isActive() {
        return this.remainingTime > 0;
    }

    get isInvulnerable() {
        return this.remainingInvulnerability > 0;
    }

    get direction() {
        return this.lockedDirection;
    }

    /** Milliseconds before the next roll, once the current one is over. */
    get cooldownRemaining() {
        return this.remainingCooldown;
    }

    /** From 0, during a roll, to 1 when the next one is ready. */
    get charge() {
        if (this.isActive) {
            return 0;
        }
        return this.remainingCooldown > 0 ? 1 - this.remainingCooldown / this.lastCooldown : 1;
    }

    /** Starts a roll and returns true, unless one is active or recharging. */
    start(direction: number): boolean {
        if (this.isActive || this.remainingCooldown > 0) {
            return false;
        }
        this.lockedDirection = direction;
        this.remainingTime = rollDuration;
        this.remainingInvulnerability = invulnerability;
        return true;
    }

    /** Advances the timers and returns the distance to travel. The cooldown only applies to a roll that ends now. */
    update(deltaTime: number, cooldown: number): number {
        this.remainingInvulnerability = Math.max(0, this.remainingInvulnerability - deltaTime);
        if (!this.isActive) {
            this.remainingCooldown = Math.max(0, this.remainingCooldown - deltaTime);
            return 0;
        }
        const rollTime = Math.min(deltaTime, this.remainingTime);
        this.remainingTime -= rollTime;
        if (!this.isActive) {
            this.startCooldown(cooldown);
        }
        return rollDistance * rollTime / rollDuration;
    }

    /** Ends the roll before its full distance. */
    stop(cooldown: number) {
        if (this.isActive) {
            this.remainingTime = 0;
            this.startCooldown(cooldown);
        }
    }

    private startCooldown(cooldown: number) {
        this.lastCooldown = cooldown;
        this.remainingCooldown = cooldown;
    }
}
