import { Ray } from '@babylonjs/core/Culling/ray.js';
import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js';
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
    private isDisposed = false;

    constructor(id: string, infos: ProjectileInfos, origin: Position, private readonly presentation: GamePresentation) {
        const { radius, direction, shooterPosition } = infos;
        this.color = projectileColors[infos.style];
        this.mesh = AssetManager.getProjectile(infos.style).createInstance(id);
        this.mesh.scaling.setAll(radius * 2);
        this.mesh.position.set(origin.x, origin.y, origin.z);

        // Rays stay near the ground, whatever the height of the weapon, so that low obstacles stop projectiles too.
        const shooter = new Vector3(shooterPosition.x, radius, shooterPosition.z);
        const start = new Vector3(origin.x, radius, origin.z);
        // The weapon can reach past a wall that the shooter is standing against.
        const wallDistance = this.getObstacleDistance(shooter, start.subtract(shooter), Vector3.Distance(shooter, start));
        if (wallDistance === Infinity) {
            const distance = this.getObstacleDistance(start, new Vector3(Math.sin(direction), 0, Math.cos(direction)), maxObstacleDistance);
            this.obstacleDistance = Math.max(0, distance - radius);
        }
        else {
            const wall = Vector3.Lerp(shooter, start, wallDistance / Vector3.Distance(shooter, start));
            this.mesh.position.set(wall.x, origin.y, wall.z);
            this.obstacleDistance = 0;
        }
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
        const particles = new ParticleSystem('particles', 100, GameRuntime.scene);
        const texture = AssetManager.flareSprite.clone();
        particles.particleTexture = texture;
        particles.emitter = this.mesh.position.clone();
        particles.color1 = this.color.toColor4();
        particles.color2 = this.color.scale(0.7).toColor4();
        particles.colorDead = new Color4(0, 0, 0, 0);
        particles.minSize = 2;
        particles.maxSize = 5;
        particles.minLifeTime = 0.1;
        particles.maxLifeTime = 0.3;
        particles.emitRate = 500;
        particles.direction1 = new Vector3(-1, 1, -1);
        particles.direction2 = new Vector3(1, 1, 1);
        particles.minEmitPower = 20;
        particles.maxEmitPower = 40;
        particles.gravity = new Vector3(0, -25, 0);
        particles.start();
        GameRuntime.schedule(() => particles.stop(), 200);
        GameRuntime.schedule(() => {
            particles.dispose();
            texture.dispose();
        }, 500);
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
