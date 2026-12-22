import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Observer } from '@babylonjs/core/Misc/observable.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Nullable } from '@babylonjs/core/types.js';
import type { ArenaWallBody } from '../../gameplay/enemies/boss/boss-presentation.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { arenaWallAlphaIndex } from '../world/soft-edge';

const color = new Color3(0.2, 0.55, 0.16);
const glow = new Color3(0.08, 0.3, 0.06);
const opacity = 0.55;
/** World units. The wall is thick enough to show its rounded top to a camera high above. */
const height = 34;
const thickness = 22;
/** Points of the rounded top, and sides of the ring. */
const profileSteps = 6;
const ringSteps = 72;
/** Seconds. */
const riseDuration = 0.6;
const fallDuration = 0.8;
const wobble = { amount: 0.05, frequency: 0.8 };

/** A thick ring of jelly around the arena. It neither collides nor stops projectiles: gameplay does. */
export class ArenaWallView implements ArenaWallBody {
    private readonly mesh: Mesh;
    private readonly scene: Scene;
    private observer: Nullable<Observer<Scene>>;
    private elapsed = 0;
    /** When the fall started, or null. */
    private fallStart: number | null = null;

    constructor(center: Position, radius: number) {
        this.scene = GameRuntime.scene;
        // From the outer foot to the inner one, over a round top: in this order, the light comes from outside.
        const shape = Array.from({ length: profileSteps + 1 }, (_, step) => {
            const angle = Math.PI * step / profileSteps;
            return new Vector3(radius + thickness * (1 + Math.cos(angle)) / 2, height * Math.sin(angle), 0);
        });
        this.mesh = MeshBuilder.CreateLathe('noproj-arena-wall', { shape, tessellation: ringSteps, closed: true }, this.scene);
        const material = new StandardMaterial('arena-wall', this.scene);
        material.diffuseColor = color;
        material.emissiveColor = glow;
        material.specularColor = new Color3(0.25, 0.35, 0.25);
        material.alpha = opacity;
        material.backFaceCulling = false;
        this.mesh.material = material;
        this.mesh.alphaIndex = arenaWallAlphaIndex;
        this.mesh.isPickable = false;
        this.mesh.checkCollisions = false;
        this.mesh.position.set(center.x, center.y, center.z);
        this.setHeight(0);
        this.observer = this.scene.onBeforeRenderObservable.add(() => this.update());
    }

    lower() {
        this.fallStart ??= this.elapsed;
    }

    private update() {
        this.elapsed += this.scene.getEngine().getDeltaTime() / 1000;
        if (this.fallStart !== null) {
            const progress = (this.elapsed - this.fallStart) / fallDuration;
            if (progress >= 1) {
                this.dispose();
                return;
            }
            this.setHeight(1 - progress * progress);
            return;
        }
        // Rises past its height, then settles.
        const remaining = 1 - Math.min(1, this.elapsed / riseDuration);
        const rise = 1 + 2.7 * (-remaining) ** 3 + 1.7 * remaining ** 2;
        this.setHeight(rise * (1 + wobble.amount * Math.sin(2 * Math.PI * wobble.frequency * this.elapsed)));
    }

    private setHeight(ratio: number) {
        // Just above 0: a null scale has no valid matrix.
        this.mesh.scaling.y = Math.max(0.01, ratio);
    }

    dispose() {
        this.scene.onBeforeRenderObservable.remove(this.observer);
        this.observer = null;
        this.mesh.dispose(false, true);
    }
}
