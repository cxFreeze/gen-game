import { distanceBetween, type Position } from '../../math/position';
import { MathUtils } from '../../math/math';
import { Random } from '../../math/random';
import { isAtSafeZoneLimit, isInSafeZone } from '../world/safe-zone';
import type { CombatSituation, EnemyBehavior } from './behaviors/enemy-behavior.interface';
import type { EnemyAttack } from './enemy-attack';
import { enemyConfig } from './enemy-config';
import type { EnemyPresentation } from './enemy-presentation.interface';
import type { EnemySteering } from './enemy-steering';
import type { EnemyTarget } from './enemy-target.interface';
import type { EnemyType } from './enemy-type.interface';

export type EnemyState = 'idle' | 'wander' | 'alert' | 'engage' | 'return';

/** What the brain sees and controls of its enemy. */
export interface EnemyBrainBody {
    readonly name: string;
    readonly position: Position;
    readonly rotation: number;
    readonly speed: number;
    hasLineOfSight(target: Position, range: number): boolean;
    recover(): void;
    onCombatStarted(): void;
}

/** Frame times, in milliseconds. The last two include the multipliers of the enemy. */
export interface EnemyFrameTime {
    readonly elapsed: number;
    readonly movement: number;
    readonly attack: number;
}

const ground = ({ x, z }: Position) => ({ x, y: z });
const directionTo = (from: Position, to: Position) => Math.atan2(to.x - from.x, to.z - from.z);

/** Decides what an enemy does: idle ⇄ wander → alert → engage → return → idle. A fight can start again on the way home. */
export class EnemyBrain {
    private currentState: EnemyState = 'idle';
    private stateTime = 0;
    private stateDuration = 0;
    private decisionCount = 0;
    private wanderTarget: Position;
    /** Hurt, or called by its group, since the last update. */
    private isProvoked = false;
    private lostTime = 0;
    private sightAge = enemyConfig.sightInterval;
    private canSeeTarget = false;
    private readonly home: Position;

    constructor(
        private readonly body: EnemyBrainBody,
        private readonly type: EnemyType,
        private readonly behavior: EnemyBehavior,
        private readonly steering: EnemySteering,
        private readonly attack: EnemyAttack,
    ) {
        const { x, y, z } = body.position;
        this.home = { x, y, z };
        this.wanderTarget = this.home;
        this.rest();
    }

    get state() {
        return this.currentState;
    }

    get spawnPosition() {
        return this.home;
    }

    /** Enters combat at the next update, if the rules allow it. */
    provoke() {
        this.isProvoked = true;
    }

    update(target: EnemyTarget, surroundAngle: number | null, time: EnemyFrameTime) {
        this.stateTime += time.elapsed;
        this.look(target, time.elapsed);
        const isProvoked = this.isProvoked;
        this.isProvoked = false;
        switch (this.currentState) {
            case 'idle':
            case 'wander':
            case 'return':
                if (this.shouldEnterCombat(target, isProvoked)) {
                    this.enter('alert', enemyConfig.alertDuration);
                    this.body.onCombatStarted();
                    this.updateAlert(target, time);
                }
                else if (this.currentState === 'idle') {
                    this.updateIdle(target, time);
                }
                else if (this.currentState === 'wander') {
                    this.updateWander(target, time);
                }
                else {
                    this.updateReturn(target, time);
                }
                break;
            case 'alert':
                this.updateAlert(target, time);
                break;
            case 'engage':
                this.updateEngage(target, surroundAngle, time);
                break;
        }
    }

    present(): Omit<EnemyPresentation, 'status'> {
        const isStunned = this.attack.phase === 'stunned';
        const isAlert = this.currentState === 'alert';
        const attack = this.attack.present();
        const movementSpeed = isStunned || isAlert || attack ? 0 : this.steering.speed;
        return {
            motion: isStunned ? 'stunned' : isAlert ? 'alert' : movementSpeed > 0 ? 'moving' : 'idle',
            motionProgress: isStunned ? this.attack.stunProgress : isAlert ? Math.min(1, this.stateTime / this.stateDuration) : 0,
            movementSpeed,
            attack,
        };
    }

    private enter(state: EnemyState, duration: number) {
        this.currentState = state;
        this.stateTime = 0;
        this.stateDuration = duration;
        this.steering.reset();
        this.steering.maxHomeDistance = state === 'idle' || state === 'wander' ? this.type.wanderRadius : null;
    }

    private rest() {
        const { minDuration, maxDuration } = enemyConfig.idle;
        this.decisionCount++;
        this.enter('idle', Random.randomRange(this.getSeed('rest'), minDuration, maxDuration));
    }

    private getSeed(key: string) {
        return `${this.body.name}-${key}-${this.decisionCount}`;
    }

    /** Looking costs a ray through the scene, so it is not done on every frame. */
    private look(target: EnemyTarget, elapsedTime: number) {
        this.sightAge += elapsedTime;
        if (this.sightAge < enemyConfig.sightInterval) {
            return;
        }
        this.sightAge = 0;
        const range = Math.max(this.type.detectionRange, this.type.stats.range);
        this.canSeeTarget = !target.isDead && distanceBetween(this.body.position, target.position) <= range
            && this.body.hasLineOfSight(target.position, range);
    }

    private shouldEnterCombat(target: EnemyTarget, isProvoked: boolean) {
        const position = ground(this.body.position);
        if (target.isDead || isInSafeZone(ground(target.position)) || isAtSafeZoneLimit(position)) {
            return false;
        }
        const distance = distanceBetween(this.body.position, target.position);
        const { detectionRange } = this.type;
        return isProvoked || distance <= detectionRange * enemyConfig.closeDetectionRatio || (this.canSeeTarget && distance <= detectionRange);
    }

    private shouldLeaveCombat(target: EnemyTarget, elapsedTime: number) {
        const distance = distanceBetween(this.body.position, target.position);
        this.lostTime = distance > this.type.detectionRange * enemyConfig.lostRatio ? this.lostTime + elapsedTime : 0;
        if (isAtSafeZoneLimit(ground(this.body.position))) {
            return true;
        }
        // Only the distance to the player counts, never the distance to the spawn point.
        return !this.attack.isCommitted && (target.isDead
            || isInSafeZone(ground(target.position))
            || this.lostTime >= enemyConfig.lostDelay);
    }

    private updateIdle(target: EnemyTarget, time: EnemyFrameTime) {
        this.steering.move({ direction: null }, 0, target, time.movement);
        if (this.stateTime < this.stateDuration) {
            return;
        }
        if (!Random.randomBool(this.getSeed('walk'), enemyConfig.wander.chance)) {
            this.rest();
            return;
        }
        const angle = Random.randomRange(this.getSeed('angle'), 0, Math.PI * 2);
        const distance = this.type.wanderRadius * Math.sqrt(Random.randomRange(this.getSeed('distance'), 0.1, 0.9));
        this.wanderTarget = { x: this.home.x + Math.sin(angle) * distance, y: this.home.y, z: this.home.z + Math.cos(angle) * distance };
        this.enter('wander', enemyConfig.wander.maxDuration);
    }

    private updateWander(target: EnemyTarget, time: EnemyFrameTime) {
        const hasTurnedAside = this.walkTo(this.wanderTarget, this.body.speed * enemyConfig.wander.speedRatio, target, time);
        if (hasTurnedAside || this.stateTime >= this.stateDuration || distanceBetween(this.body.position, this.wanderTarget) <= 3) {
            this.rest();
        }
    }

    private updateAlert(target: EnemyTarget, time: EnemyFrameTime) {
        this.steering.move({ direction: null, facing: directionTo(this.body.position, target.position) }, 0, target, time.movement);
        if (this.stateTime >= this.stateDuration) {
            this.lostTime = 0;
            this.enter('engage', Infinity);
            this.attack.delay(Random.randomRange(this.getSeed('first-attack'), 0, enemyConfig.maxFirstDelay));
        }
    }

    private updateEngage(target: EnemyTarget, surroundAngle: number | null, time: EnemyFrameTime) {
        if (this.shouldLeaveCombat(target, time.elapsed)) {
            this.attack.cancel();
            // Forgetting the player heals at once, wherever the enemy is.
            this.body.recover();
            const distance = distanceBetween(this.body.position, this.home);
            this.enter('return', distance / Math.max(1, this.body.speed) * 1000 * enemyConfig.maxReturnRatio);
            return;
        }
        const situation = this.getSituation(target, surroundAngle);
        if (!this.attack.update(situation, target, time.attack, time.movement)) {
            this.steering.move(this.behavior.getMovement(situation), this.body.speed, target, time.movement);
        }
    }

    private getSituation(target: EnemyTarget, surroundAngle: number | null): CombatSituation {
        const targetDirection = directionTo(this.body.position, target.position);
        return {
            position: this.body.position,
            target: target.position,
            distance: distanceBetween(this.body.position, target.position),
            targetDirection,
            isFacingTarget: Math.cos(MathUtils.angleDifference(this.body.rotation, targetDirection)) > 0.95,
            hasClearShot: this.canSeeTarget,
            range: this.type.stats.range,
            surroundAngle: surroundAngle ?? targetDirection + Math.PI,
            side: this.steering.side,
            attackCount: this.attack.launchCount,
        };
    }

    private updateReturn(target: EnemyTarget, time: EnemyFrameTime) {
        this.walkTo(this.home, this.body.speed, target, time);
        if (distanceBetween(this.body.position, this.home) <= enemyConfig.homeDistance || this.stateTime >= this.stateDuration) {
            this.rest();
        }
    }

    private walkTo(destination: Position, speed: number, target: EnemyTarget, time: EnemyFrameTime) {
        return this.steering.move({ direction: directionTo(this.body.position, destination) }, speed, target, time.movement);
    }
}
