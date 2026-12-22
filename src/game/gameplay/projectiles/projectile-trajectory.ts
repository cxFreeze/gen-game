import type { Position } from '../../math/position';
import type { Faction } from '../combat/faction.interface';
import type { StatusCharges } from '../combat/status-effects';
import type { BossAsset, EnemyAsset } from '../world/asset-types.interface';

/** Look of a projectile: the color of the enemy that shoots it, or the element that the player's items give it. */
export type ProjectileStyle = 'player' | 'fire' | 'poison' | 'ice' | EnemyAsset | BossAsset;

export interface ProjectileEffects extends StatusCharges {
    /** Enemies that it passes through. */
    readonly piercing: number;
    readonly ricochets: number;
    /** Part of the damage also dealt around each impact. */
    readonly explosionDamage: number;
    /** Turn speed toward a close enemy, in radians per second. */
    readonly homing: number;
}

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
    /** Flies over open ground only: looking for obstacles would be a waste. */
    ignoresObstacles?: boolean;
    /** What the player's items add to the projectile. */
    effects?: ProjectileEffects;
}

/** Moves a projectile step by step, so that its direction may change on the way. */
export class ProjectileTrajectory {
    private readonly speed: number;
    private currentDirection: number;
    private currentPosition: Position;
    private remainingRange: number;
    /** Until the end of the range or the obstacle. */
    private remainingDistance: number;
    private isStoppedByObstacle: boolean;

    constructor(infos: Pick<ProjectileInfos, 'speed' | 'direction' | 'range'>, origin: Position, obstacleDistance: number) {
        this.speed = infos.speed * 30;
        this.currentDirection = infos.direction;
        this.currentPosition = { x: origin.x, y: origin.y, z: origin.z };
        this.remainingRange = infos.range;
        this.remainingDistance = Math.max(0, Math.min(infos.range, obstacleDistance));
        this.isStoppedByObstacle = obstacleDistance <= infos.range;
    }

    get position() {
        return this.currentPosition;
    }

    get direction() {
        return this.currentDirection;
    }

    /** Distance left before the end of the range, whatever the obstacle ahead. */
    get freeRange() {
        return this.remainingRange;
    }

    /** Changes the way of the projectile, with the distance to the first obstacle on the new one. */
    redirect(direction: number, range: number, obstacleDistance: number) {
        this.currentDirection = direction;
        this.remainingRange = range;
        this.remainingDistance = Math.max(0, Math.min(range, obstacleDistance));
        this.isStoppedByObstacle = obstacleDistance <= range;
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
            x: x + Math.sin(this.currentDirection) * distance,
            y,
            z: z + Math.cos(this.currentDirection) * distance,
        };
        this.remainingDistance -= distance;
        this.remainingRange -= distance;
    }
}
