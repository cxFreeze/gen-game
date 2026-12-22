import { Ray } from '@babylonjs/core/Culling/ray.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Position } from '../../math/position';
import type { ProjectileBody } from '../../gameplay/projectiles/projectile-body.interface';
import type { ProjectileInfos } from '../../gameplay/projectiles/projectile-trajectory';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager, projectileColors } from '../assets/assets';
import type { GamePresentation } from '../game-presentation';

const maxObstacleDistance = 500;

/** Characters are hit by gameplay rules, so only the scenery stops the ray. */
const isObstacle = (mesh: AbstractMesh) => mesh.isPickable && mesh.name !== 'player' && !mesh.name.startsWith('char-') && !mesh.name.startsWith('noproj-')
    && !mesh.name.includes('collider') && !mesh.name.includes('projectile');

export class ProjectileView implements ProjectileBody {
    readonly mesh;
    readonly obstacleDistance: number;
    private readonly color;
    private readonly radius: number;
    private isDisposed = false;

    constructor(id: string, infos: ProjectileInfos, origin: Position, private readonly presentation: GamePresentation) {
        const { radius, direction, shooterPosition } = infos;
        this.radius = radius;
        this.color = projectileColors[infos.style];
        this.mesh = AssetManager.getProjectile(infos.style).createInstance(id);
        this.mesh.scaling.setAll(radius * 2);
        this.mesh.position.set(origin.x, origin.y, origin.z);

        if (infos.ignoresObstacles) {
            this.obstacleDistance = Infinity;
            return;
        }
        // Rays stay near the ground, whatever the height of the weapon, so that low obstacles stop projectiles too.
        const shooter = new Vector3(shooterPosition.x, radius, shooterPosition.z);
        const start = new Vector3(origin.x, radius, origin.z);
        // The weapon can reach past a wall that the shooter is standing against.
        const wallDistance = this.getObstacleDistance(shooter, start.subtract(shooter), Vector3.Distance(shooter, start));
        if (wallDistance === Infinity) {
            this.obstacleDistance = this.measureObstacleDistance(direction);
        }
        else {
            const wall = Vector3.Lerp(shooter, start, wallDistance / Vector3.Distance(shooter, start));
            this.mesh.position.set(wall.x, origin.y, wall.z);
            this.obstacleDistance = 0;
        }
    }

    measureObstacleDistance(direction: number): number {
        const start = new Vector3(this.mesh.position.x, this.radius, this.mesh.position.z);
        const distance = this.getObstacleDistance(start, new Vector3(Math.sin(direction), 0, Math.cos(direction)), maxObstacleDistance);
        return Math.max(0, distance - this.radius);
    }

    private getObstacleDistance(start: Vector3, direction: Vector3, length: number) {
        // A custom predicate replaces Babylon's default filter, so isObstacle also checks pickability.
        const hit = GameRuntime.scene.pickWithRay(new Ray(start, direction.normalize(), length), isObstacle);
        return hit?.pickedMesh ? hit.distance : Infinity;
    }

    get position() {
        return this.mesh.position;
    }

    setPosition(position: Position) {
        this.mesh.position.set(position.x, position.y, position.z);
    }

    showImpact() {
        this.presentation.impacts.play(this.mesh.position, this.color);
    }

    showExplosion(radius: number) {
        this.presentation.impacts.play(this.mesh.position, this.color, radius);
    }

    dispose() {
        if (this.isDisposed) {
            return;
        }
        this.isDisposed = true;
        this.mesh.dispose();
        this.presentation.removeProjectile(this.mesh.name);
    }
}
