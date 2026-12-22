import { MathUtils } from '../../math/math';
import type { Position } from '../../math/position';
import type { Faction } from '../combat/faction.interface';
import { turnToward } from '../player/fire-arc';
import { isInWorldBounds } from '../world/world-bounds';
import { worldConfig } from '../world/world-config';
import { projectileConfig } from './projectile-config';
import { ProjectileTrajectory, type ProjectileEffects, type ProjectileInfos } from './projectile-trajectory';
import type { ProjectileBody } from './projectile-body.interface';

export class Projectile {
    readonly faction: Faction;
    readonly radius: number;
    readonly effects: ProjectileEffects | undefined;
    /** Characters already hit: a projectile that goes on never hits the same one twice. */
    readonly hitTargets = new Set<object>();
    private readonly trajectory;
    private currentDamage: number;
    private lastPosition: Position;
    private remainingPiercing: number;
    private remainingRicochets: number;
    private homingDelay = 0;
    private hasMoved = false;
    private hasDestroyed = false;

    constructor(infos: ProjectileInfos, private readonly body: ProjectileBody) {
        this.faction = infos.faction;
        this.currentDamage = infos.damage;
        this.radius = infos.radius;
        this.effects = infos.effects;
        this.remainingPiercing = infos.effects?.piercing ?? 0;
        this.remainingRicochets = infos.effects?.ricochets ?? 0;
        this.lastPosition = infos.shooterPosition;
        this.trajectory = new ProjectileTrajectory(infos, body.position, body.obstacleDistance);
    }

    get damage() {
        return this.currentDamage;
    }

    get position() {
        return this.trajectory.position;
    }

    get direction() {
        return this.trajectory.direction;
    }

    /** Where the last step started; the shooter's position for the first step. */
    get previousPosition() {
        return this.lastPosition;
    }

    /** The projectile has nowhere left to go: end of range, obstacle, or edge of the world. */
    get hasReachedLimit() {
        return this.trajectory.hasReachedLimit || !isInWorldBounds(this.position.x, this.position.z, worldConfig.safeDrawWorldSize);
    }

    get hasHitObstacle() {
        return this.trajectory.hasHitObstacle;
    }

    get isDestroyed() {
        return this.hasDestroyed;
    }

    get canRicochet() {
        return this.remainingRicochets > 0;
    }

    update(deltaTime: number) {
        if (this.hasDestroyed) {
            return;
        }
        if (this.hasMoved) {
            this.lastPosition = this.position;
        }
        this.hasMoved = true;
        this.trajectory.advance(deltaTime);
        this.body.setPosition(this.position);
    }

    /** Counts the time until the next turn; true when the projectile may turn now. */
    isReadyToTurn(deltaTime: number): boolean {
        if (!this.effects?.homing) {
            return false;
        }
        this.homingDelay -= deltaTime;
        if (this.homingDelay > 0) {
            return false;
        }
        this.homingDelay = Math.max(0, this.homingDelay + projectileConfig.homing.interval);
        return true;
    }

    /** Turns toward a position, as far as its turn speed allows in one interval. */
    turnToward(target: Position) {
        const { interval, minAngle } = projectileConfig.homing;
        const targetDirection = this.getDirectionTo(target);
        if (this.hasDestroyed || Math.abs(MathUtils.angleDifference(this.direction, targetDirection)) < minAngle) {
            return;
        }
        const direction = turnToward(this.direction, targetDirection, (this.effects?.homing ?? 0) * interval / 1000);
        this.redirect(direction, this.trajectory.freeRange);
    }

    /** Goes through the character it has just hit. Returns false when it cannot. */
    pierce(): boolean {
        if (this.remainingPiercing <= 0) {
            return false;
        }
        this.remainingPiercing--;
        return true;
    }

    /** Leaves toward another target, weaker, with enough range to reach it. */
    ricochet(target: Position) {
        const { maxDistance, damageRatio } = projectileConfig.ricochet;
        this.remainingRicochets--;
        this.currentDamage *= damageRatio;
        this.lastPosition = this.position;
        this.redirect(this.getDirectionTo(target), Math.max(maxDistance, this.trajectory.freeRange));
    }

    private redirect(direction: number, range: number) {
        this.trajectory.redirect(direction, range, this.body.measureObstacleDistance(direction));
    }

    private getDirectionTo({ x, z }: Position) {
        return Math.atan2(x - this.position.x, z - this.position.z);
    }

    showImpact() {
        if (this.effects?.explosionDamage) {
            this.body.showExplosion(projectileConfig.explosionRadius);
        }
        else {
            this.body.showImpact();
        }
    }

    /** Ends on a character or an obstacle, with an impact. */
    destroy() {
        if (!this.hasDestroyed) {
            this.hasDestroyed = true;
            this.showImpact();
            this.body.dispose();
        }
    }

    /** Vanishes without an impact. */
    dispose() {
        if (!this.hasDestroyed) {
            this.hasDestroyed = true;
            this.body.dispose();
        }
    }
}
