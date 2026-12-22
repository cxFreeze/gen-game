import { distanceBeforeCircle } from '../../math/geometry';
import { MathUtils } from '../../math/math';
import { distanceBetween, type Position } from '../../math/position';
import { hasHitTarget } from '../combat/hit-test';
import { playerConfig } from '../player/player-config';
import { isEnemyMoveAllowed } from '../world/safe-zone';
import type { MovementOrder } from './behaviors/enemy-behavior.interface';
import { enemyConfig } from './enemy-config';
import type { SeparationPush } from './enemy-separation';
import type { EnemyTarget } from './enemy-target.interface';

const { avoidance, separation, turnSpeed } = enemyConfig;
/** Part of a dash step under which an obstacle is considered to stop it. */
const minDashProgress = 0.5;
const contactTolerance = 0.5;

/** The operations of a character that steering needs. */
export interface SteeredBody {
    readonly position: Position;
    readonly hitRadius: number;
    rotation: number;
    moveBy(x: number, z: number, isPositionValid?: (position: Position) => boolean): void;
}

/** Moves an enemy: turning, going around obstacles, separation from its neighbors, and the places it must not enter. */
export class EnemySteering {
    /** Set by the enemy system before each update. */
    push: SeparationPush = { x: 0, z: 0 };
    /** While set, the enemy may not go farther than this from its spawn point. */
    maxHomeDistance: number | null = null;
    side: 1 | -1;
    private blockedTime = 0;
    private avoidanceTime = 0;
    private requestedSpeed = 0;
    private readonly home: Position;

    constructor(
        private readonly body: SteeredBody,
        home: Position,
        startsLeft: boolean,
        /** Whether the walls of the moment let the enemy through. */
        private readonly canMove: (from: Position, to: Position) => boolean = () => true,
    ) {
        this.home = { x: home.x, y: home.y, z: home.z };
        this.side = startsLeft ? 1 : -1;
    }

    /** World units per second asked for by the last order; 0 when standing. */
    get speed() {
        return this.requestedSpeed;
    }

    reset() {
        this.requestedSpeed = 0;
        this.blockedTime = 0;
        this.avoidanceTime = 0;
    }

    /** Follows an order, plus the push of the neighbors. Returns true when an obstacle has just forced the enemy to turn aside. */
    move(order: MovementOrder, speed: number, target: EnemyTarget, deltaTime: number): boolean {
        const seconds = deltaTime / 1000;
        this.requestedSpeed = 0;
        let x = 0;
        let z = 0;
        if (order.direction !== null) {
            this.avoidanceTime = Math.max(0, this.avoidanceTime - deltaTime);
            const direction = order.direction + (this.avoidanceTime > 0 ? this.side * avoidance.angle : 0);
            const difference = this.turn(order.facing ?? direction, deltaTime);
            // An enemy that looks where it goes turns before it walks.
            const ratio = order.facing === undefined ? Math.max(0, Math.cos(difference)) : 1;
            this.requestedSpeed = speed * ratio;
            x = Math.sin(direction) * this.requestedSpeed * seconds;
            z = Math.cos(direction) * this.requestedSpeed * seconds;
        }
        else if (order.facing !== undefined) {
            this.turn(order.facing, deltaTime);
        }
        const pushDistance = Math.max(speed, separation.minSpeed) * seconds;
        const { requested, progress } = this.translate(x + this.push.x * pushDistance, z + this.push.z * pushDistance, target);
        return order.direction !== null && this.updateAvoidance(requested, progress, deltaTime);
    }

    /** Turns toward a direction and returns the angle that was missing. */
    turn(direction: number, deltaTime: number): number {
        const difference = MathUtils.angleDifference(this.body.rotation, direction);
        const maxRotation = turnSpeed * deltaTime / 1000;
        this.body.rotation += Math.max(-maxRotation, Math.min(maxRotation, difference));
        return difference;
    }

    /** One step of a dash. A player that rolls through it is only touched once vulnerable again. */
    dash(direction: number, distance: number, target: EnemyTarget): 'free' | 'contact' | 'blocked' {
        const { x, y, z } = this.body.position;
        const { requested, progress } = this.translate(Math.sin(direction) * distance, Math.cos(direction) * distance, target);
        const hasContact = !target.isDead && hasHitTarget({ x, y, z }, this.body.position, this.body.hitRadius + contactTolerance, target.position, playerConfig.hitRadius);
        if (hasContact && !(target.isPassingThroughEnemies && target.isInvulnerable)) {
            return 'contact';
        }
        return progress < requested * minDashProgress ? 'blocked' : 'free';
    }

    /** Moves as far as allowed; `requested` leaves out what the player's body prevents. */
    private translate(x: number, z: number, target: EnemyTarget) {
        const length = Math.hypot(x, z);
        if (length < 1e-6) {
            return { requested: 0, progress: 0 };
        }
        const start = { x: this.body.position.x, y: this.body.position.y, z: this.body.position.z };
        const direction = { x: x / length, y: z / length };
        // The player is never pushed nor walked into, since it could not get out.
        const requested = target.isDead || target.isPassingThroughEnemies ? length : distanceBeforeCircle(
            { x: start.x, y: start.z }, direction, length,
            { x: target.position.x, y: target.position.z }, this.body.hitRadius + playerConfig.hitRadius,
        );
        if (requested <= 0) {
            return { requested: 0, progress: 0 };
        }
        this.body.moveBy(direction.x * requested, direction.y * requested, position => this.isMoveAllowed(start, position));
        const progress = (this.body.position.x - start.x) * direction.x + (this.body.position.z - start.z) * direction.y;
        return { requested, progress };
    }

    private isMoveAllowed(from: Position, to: Position) {
        if (!isEnemyMoveAllowed({ x: from.x, y: from.z }, { x: to.x, y: to.z }) || !this.canMove(from, to)) {
            return false;
        }
        const homeDistance = distanceBetween(to, this.home);
        return this.maxHomeDistance === null || homeDistance <= this.maxHomeDistance || homeDistance < distanceBetween(from, this.home);
    }

    private updateAvoidance(requested: number, progress: number, deltaTime: number): boolean {
        if (progress >= requested * avoidance.minProgress) {
            this.blockedTime = 0;
            return false;
        }
        this.blockedTime += deltaTime;
        if (this.blockedTime < avoidance.delay) {
            return false;
        }
        this.blockedTime = 0;
        this.avoidanceTime = avoidance.duration;
        this.side = this.side === 1 ? -1 : 1;
        return true;
    }
}
