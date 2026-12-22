import type { Position } from '../../math/position';
import type { Faction } from '../combat/faction.interface';
import type { EnemyAsset } from '../world/asset-types.interface';

/** Look of a projectile: the color of the enemy that shoots it. */
export type ProjectileStyle = 'player' | EnemyAsset;

export interface ProjectileInfos {
    faction: Faction;
    style: ProjectileStyle;
    /** The shot starts at the weapon, but also hits what stands between the shooter and the weapon. */
    shooterPosition: Position;
    /** World units per second, divided by 30. */
    speed: number;
    direction: number;
    damage: number;
    range: number;
    radius: number;
}

/** Moves a projectile step by step, so that its direction may change on the way. */
export class ProjectileTrajectory {
    private readonly speed: number;
    private readonly direction: number;
    private currentPosition: Position;
    private remainingDistance: number;
    private readonly isStoppedByObstacle: boolean;

    constructor(infos: Pick<ProjectileInfos, 'speed' | 'direction' | 'range'>, origin: Position, obstacleDistance: number) {
        this.speed = infos.speed * 30;
        this.direction = infos.direction;
        this.currentPosition = { x: origin.x, y: origin.y, z: origin.z };
        this.remainingDistance = Math.max(0, Math.min(infos.range, obstacleDistance));
        this.isStoppedByObstacle = obstacleDistance <= infos.range;
    }

    get position() {
        return this.currentPosition;
    }

    get hasReachedLimit() {
        return this.remainingDistance <= 0;
    }

    /** The way ends against an obstacle, not in the air at the end of the range. */
    get hasHitObstacle() {
        return this.isStoppedByObstacle && this.hasReachedLimit;
    }

    advance(deltaTime: number) {
        const distance = Math.min(this.speed * deltaTime / 1000, this.remainingDistance);
        const { x, y, z } = this.currentPosition;
        this.currentPosition = {
            x: x + Math.sin(this.direction) * distance,
            y,
            z: z + Math.cos(this.direction) * distance,
        };
        this.remainingDistance -= distance;
    }
}
