import type { Position } from '../../math/position';
export interface ProjectileBody {
    readonly position: Position;
    readonly obstacleDistance: number;
    /** Distance from the current position to the first obstacle of the scenery in another direction. */
    measureObstacleDistance(direction: number): number;
    setPosition(position: Position): void;
    showImpact(): void;
    /** An impact that hurts everything within this radius. */
    showExplosion(radius: number): void;
    dispose(): void;
}
