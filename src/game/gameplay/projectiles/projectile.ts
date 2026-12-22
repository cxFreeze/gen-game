import type { Position } from '../../math/position';
import type { Faction } from '../combat/faction.interface';
import { isInWorldBounds } from '../world/world-bounds';
import { worldConfig } from '../world/world-config';
import { ProjectileTrajectory, type ProjectileInfos } from './projectile-trajectory';
import type { ProjectileBody } from './projectile-body.interface';

export class Projectile {
    readonly faction: Faction;
    readonly damage: number;
    readonly radius: number;
    private readonly trajectory;
    private lastPosition: Position;
    private hasMoved = false;
    private hasDestroyed = false;

    constructor(infos: ProjectileInfos, private readonly body: ProjectileBody) {
        this.faction = infos.faction;
        this.damage = infos.damage;
        this.radius = infos.radius;
        this.lastPosition = infos.shooterPosition;
        this.trajectory = new ProjectileTrajectory(infos, body.position, body.obstacleDistance);
    }

    get position() {
        return this.trajectory.position;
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

    /** Ends on a character or an obstacle, with an impact. */
    destroy() {
        if (!this.hasDestroyed) {
            this.hasDestroyed = true;
            this.body.showImpact();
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
