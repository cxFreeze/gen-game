import type { CombatSituation, EnemyBehavior } from './behaviors/enemy-behavior.interface';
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
            kind: attackKind,
            phase: this.currentPhase,
            progress: this.phaseProgress,
            direction: this.direction,
            isDirectionLocked: this.isDirectionLocked,
            length: dash?.distance ?? this.type.stats.range,
        };
    }

    private enter(phase: EnemyAttackPhase) {
        this.currentPhase = phase;
        this.elapsedTime = 0;
    }

    private get phaseProgress() {
        const { dash } = this.behavior;
        switch (this.currentPhase) {
            case 'windup':
                return Math.min(1, this.elapsedTime / this.type.windup);
            case 'strike':
                return Math.min(1, dash ? this.dashedDistance / dash.distance : this.elapsedTime / enemyConfig.shotStrikeDuration);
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
        this.behavior.getShots?.(this.direction, this.count).forEach(this.options.fire);
        this.count++;
    }

    private updateStrike(target: EnemyTarget, movementTime: number) {
        const { dash, attackKind } = this.behavior;
        if (!dash) {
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
