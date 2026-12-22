/** Durations are in milliseconds, damage in health points per second and per charge. */
export const statusConfig = {
    /** The damage of every effect is dealt in whole points, at this interval. */
    damageInterval: 500,
    burn: { damage: 4, duration: 3000, maxCharges: 3 },
    poison: {
        damage: 2,
        duration: 6000,
        maxCharges: 5,
        /** On death, this many charges go to the enemies within this distance. */
        spread: { charges: 1, distance: 50 },
    },
    frost: {
        /** What is left of the speed and of the rate. */
        slowdown: 0.65,
        duration: 2500,
        hitsToFreeze: 4,
        freezeDuration: 1200,
        /** After a freeze. */
        freezeImmunity: 4000,
    },
};

/** Charges of burn and poison, and cold hits, given at once. */
export interface StatusCharges {
    readonly burn: number;
    readonly poison: number;
    readonly frost: number;
}

/** The effect to show, from the most to the least important. */
export type StatusKind = 'freeze' | 'burn' | 'poison' | 'frost';

/** How much the effects act on a character. */
export interface StatusResistance {
    /** Part of the damage of burn and poison that it takes. */
    readonly damageRatio: number;
    /** What the cold leaves of its speed and of its rate. */
    readonly slowdown: number;
    readonly canFreeze: boolean;
}

const noResistance: StatusResistance = { damageRatio: 1, slowdown: statusConfig.frost.slowdown, canFreeze: true };

/** Burn, poison and cold on one enemy. */
export class StatusEffects {
    private burnCharges = 0;
    private burnTime = 0;
    /** Time left of each charge. */
    private poisonTimes: number[] = [];
    private frostTime = 0;
    private frostHits = 0;
    private freezeTime = 0;
    private freezeImmunity = 0;
    /** Damage accumulated since the last time some was dealt. */
    private pendingDamage = 0;
    private damageDelay = statusConfig.damageInterval;

    constructor(private readonly resistance = noResistance) {}

    get isPoisoned() {
        return this.poisonTimes.length > 0;
    }

    get isFrozen() {
        return this.freezeTime > 0;
    }

    /** Applies to the speed and to the rate of the attacks: 1 is normal, 0 stops the enemy. */
    get speedMultiplier() {
        if (this.isFrozen) {
            return 0;
        }
        return this.frostTime > 0 ? this.resistance.slowdown : 1;
    }

    get mainKind(): StatusKind | null {
        if (this.isFrozen) {
            return 'freeze';
        }
        if (this.burnCharges > 0) {
            return 'burn';
        }
        if (this.isPoisoned) {
            return 'poison';
        }
        return this.frostTime > 0 ? 'frost' : null;
    }

    apply({ burn, poison, frost }: Partial<StatusCharges>) {
        if (burn) {
            this.burnCharges = Math.min(statusConfig.burn.maxCharges, this.burnCharges + burn);
            this.burnTime = statusConfig.burn.duration;
        }
        for (let charge = 0; charge < (poison ?? 0); charge++) {
            if (this.poisonTimes.length >= statusConfig.poison.maxCharges) {
                // The oldest charge is the first one.
                this.poisonTimes.shift();
            }
            this.poisonTimes.push(statusConfig.poison.duration);
        }
        for (let hit = 0; hit < (frost ?? 0); hit++) {
            this.applyFrost();
        }
    }

    /** Advances the effects, and returns the damage to deal now. */
    update(deltaTime: number): number {
        this.freezeTime = Math.max(0, this.freezeTime - deltaTime);
        this.freezeImmunity = Math.max(0, this.freezeImmunity - deltaTime);
        this.frostTime = Math.max(0, this.frostTime - deltaTime);
        if (this.frostTime === 0) {
            this.frostHits = 0;
        }
        if (this.burnCharges === 0 && !this.isPoisoned) {
            return 0;
        }

        const { damageRatio } = this.resistance;
        this.pendingDamage += damageRatio * this.burnCharges * statusConfig.burn.damage * Math.min(deltaTime, this.burnTime) / 1000;
        this.burnTime = Math.max(0, this.burnTime - deltaTime);
        if (this.burnTime === 0) {
            this.burnCharges = 0;
        }
        for (const time of this.poisonTimes) {
            this.pendingDamage += damageRatio * statusConfig.poison.damage * Math.min(deltaTime, time) / 1000;
        }
        this.poisonTimes = this.poisonTimes.map(time => time - deltaTime).filter(time => time > 0);
        return this.takeDueDamage(deltaTime);
    }

    /** Whole points at each interval, then all that is left when the last effect ends. */
    private takeDueDamage(deltaTime: number) {
        const hasEnded = this.burnCharges === 0 && !this.isPoisoned;
        this.damageDelay -= deltaTime;
        if (!hasEnded && this.damageDelay > 0) {
            return 0;
        }
        const damage = hasEnded ? Math.round(this.pendingDamage) : Math.floor(this.pendingDamage);
        this.pendingDamage = hasEnded ? 0 : this.pendingDamage - damage;
        this.damageDelay = hasEnded ? statusConfig.damageInterval : Math.max(0, this.damageDelay + statusConfig.damageInterval);
        return damage;
    }

    private applyFrost() {
        const { duration, hitsToFreeze, freezeDuration, freezeImmunity } = statusConfig.frost;
        this.frostTime = duration;
        if (this.freezeImmunity > 0 || !this.resistance.canFreeze) {
            return;
        }
        this.frostHits++;
        if (this.frostHits >= hitsToFreeze) {
            this.frostHits = 0;
            this.freezeTime = freezeDuration;
            this.freezeImmunity = freezeDuration + freezeImmunity;
        }
    }

    getState() {
        return { burn: this.burnCharges, poison: this.poisonTimes.length, isChilled: this.frostTime > 0, isFrozen: this.isFrozen };
    }
}
