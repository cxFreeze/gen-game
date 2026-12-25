import type { CombatSituation, EnemyBehavior, EnemySalvo } from './behaviors/enemy-behavior.interface';
import { enemyConfig } from './enemy-config';
import type { EnemyAttackPresentation } from './enemy-presentation.interface';
import type { EnemySteering } from './enemy-steering';
import type { EnemyTarget } from './enemy-target.interface';
import type { EnemyType } from './enemy-type.interface';

export type EnemyAttackPhase = 'windup' | 'strike' | 'recover' | 'stunned';

/** Statistics of the attack once the elite status and the multipliers are applied. */
export interface EnemyAttackOptions {
    readonly damage: number;
    readonly fire: (direction: number) => void;
    /** A charge has just ended on the target or on an obstacle. */
    readonly onChargeImpact?: () => void;
}

/** Sequence of one attack: windup, strike, recovery, then a cooldown. */
export class EnemyAttack {
    private currentPhase: EnemyAttackPhase | null = null;
    private elapsedTime = 0;
    private cooldown = 0;
    private direction = 0;
    private isDirectionLocked = false;
    private dashedDistance = 0;
    private count = 0;
    /** The salvo of the attack in progress, if it is one. */
    private salvo: EnemySalvo | undefined;
    private isSalvoNext = false;
    private volleyCount = 0;

    constructor(
        private readonly type: EnemyType,
        private readonly behavior: EnemyBehavior,
        private readonly steering: EnemySteering,
        private readonly options: EnemyAttackOptions,
    ) {}

    get phase() {
        return this.currentPhase;
    }

    get launchCount() {
        return this.count;
    }

    /** The strike has started and its consequences must run to their end. */
    get isCommitted() {
        return this.currentPhase === 'strike' || this.currentPhase === 'stunned';
    }

    get stunProgress() {
        return this.currentPhase === 'stunned' ? this.phaseProgress : 0;
    }

    /** Prepares the first attack of a fight. */
    delay(duration: number) {
        this.cooldown = Math.max(this.cooldown, duration);
        this.isSalvoNext = false;
    }

    cancel() {
        this.currentPhase = null;
        this.elapsedTime = 0;
    }

    /**
     * Advances the attack, or starts one. Returns false when the enemy is free to move.
     * `attackTime` and `movementTime` are the frame time once the rate and speed multipliers are applied.
     */
    update(situation: CombatSituation, target: EnemyTarget, attackTime: number, movementTime: number): boolean {
        this.cooldown = Math.max(0, this.cooldown - attackTime);
        if (this.currentPhase === null) {
            if (this.cooldown > 0 || attackTime <= 0 || !this.behavior.shouldAttack(situation)) {
                return false;
            }
            this.enter('windup');
            this.salvo = this.isSalvoNext ? this.behavior.salvo : undefined;
            this.volleyCount = 0;
            this.isDirectionLocked = false;
            this.direction = situation.targetDirection;
            return true;
        }
        this.elapsedTime += attackTime;
        switch (this.currentPhase) {
            case 'windup':
                this.updateWindup(situation, target, movementTime);
                break;
            case 'strike':
                this.updateStrike(target, movementTime);
                break;
            default:
                if (this.phaseProgress >= 1) {
                    this.cancel();
                }
        }
        return true;
    }

    present(): EnemyAttackPresentation | null {
        if (this.currentPhase === null || this.currentPhase === 'stunned') {
            return null;
        }
        const { attackKind, dash } = this.behavior;
        return {
            kind: this.salvo ? 'salvo' : attackKind,
            phase: this.currentPhase,
            progress: this.phaseProgress,
            direction: this.direction,
            isDirectionLocked: this.isDirectionLocked,
            length: dash?.distance ?? this.type.stats.range,
            volleyCount: this.volleyCount,
            nextVolleyProgress: this.nextVolleyProgress,
        };
    }

    private enter(phase: EnemyAttackPhase) {
        this.currentPhase = phase;
        this.elapsedTime = 0;
    }

    private get nextVolleyProgress() {
        if (!this.salvo || this.currentPhase !== 'strike' || this.volleyCount >= this.salvo.volleyCount) {
            return 0;
        }
        return Math.max(0, Math.min(1, this.elapsedTime / this.salvo.interval - this.volleyCount + 1));
    }

    /** From the first volley to the end of the last one. */
    private get shotStrikeDuration() {
        const salvoDuration = this.salvo ? (this.salvo.volleyCount - 1) * this.salvo.interval : 0;
        return salvoDuration + enemyConfig.shotStrikeDuration;
    }

    private get phaseProgress() {
        const { dash } = this.behavior;
        switch (this.currentPhase) {
            case 'windup':
                return Math.min(1, this.elapsedTime / this.type.windup);
            case 'strike':
                return Math.min(1, dash ? this.dashedDistance / dash.distance : this.elapsedTime / this.shotStrikeDuration);
            case 'recover':
                return Math.min(1, this.elapsedTime / this.type.recovery);
            case 'stunned':
                return Math.min(1, this.elapsedTime / (dash?.obstacleStun || 1));
            default:
                return 0;
        }
    }

    private updateWindup(situation: CombatSituation, target: EnemyTarget, movementTime: number) {
        this.isDirectionLocked ||= this.type.windup - this.elapsedTime < this.behavior.aimLock;
        if (!this.isDirectionLocked) {
            this.direction = situation.targetDirection;
        }
        this.steering.move({ direction: null, facing: this.direction }, 0, target, movementTime);
        if (this.elapsedTime < this.type.windup) {
            return;
        }
        this.isDirectionLocked = true;
        this.enter('strike');
        this.dashedDistance = 0;
        this.startCooldown();
        const attackCount = this.count++;
        this.isSalvoNext = !this.isSalvoNext;
        if (this.salvo) {
            this.updateSalvo(this.salvo);
        }
        else {
            this.behavior.getShots?.(this.direction, attackCount).forEach(this.options.fire);
            this.volleyCount = 1;
        }
    }

    /** Sends the volleys that are due. The cooldown counts from the last one. */
    private updateSalvo(salvo: EnemySalvo) {
        while (this.volleyCount < salvo.volleyCount && this.elapsedTime >= this.volleyCount * salvo.interval) {
            // The attack in progress is already counted.
            salvo.getShots(this.volleyCount, this.count - 1).forEach(this.options.fire);
            this.volleyCount++;
            this.startCooldown();
        }
    }

    private updateStrike(target: EnemyTarget, movementTime: number) {
        const { dash, attackKind } = this.behavior;
        if (!dash) {
            if (this.salvo) {
                this.updateSalvo(this.salvo);
            }
            if (this.phaseProgress >= 1) {
                this.enter('recover');
            }
            return;
        }
        const step = Math.min(dash.speed * movementTime / 1000, dash.distance - this.dashedDistance);
        const result = this.steering.dash(this.direction, step, target);
        this.dashedDistance += step;
        if (result === 'contact') {
            target.takeDamage(this.options.damage);
        }
        if (result !== 'free' && attackKind === 'charge') {
            this.options.onChargeImpact?.();
        }
        if (result !== 'free' || this.dashedDistance >= dash.distance) {
            // The rest after a dash counts from its end.
            this.startCooldown();
            this.enter(result === 'blocked' && dash.obstacleStun > 0 ? 'stunned' : 'recover');
        }
    }

    private startCooldown() {
        this.cooldown = 1000 / this.type.stats.fireRate;
    }
}
