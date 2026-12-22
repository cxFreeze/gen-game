import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { EnemyAppearance, EnemyBody } from '../../gameplay/enemies/enemy-presentation.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager } from '../assets/assets';
import type { GamePresentation } from '../game-presentation';
import { LightingManager } from '../lighting/lighting';
import { CharacterView, enemyCollisionGroup, playerCollisionGroup } from './character-view';
import { HitFlashPlugin } from './hit-flash-plugin';

const colliderHeight = 10;
const shotHeight = 6;
/** Part of the radius that stops against the scenery, so that big enemies can walk between trees. */
const collisionRadiusRatio = 0.7;

/**
 * An invisible cylinder that moves, collides and blocks the view, with the model as its child.
 * Animate the visual only: nothing in the game depends on its shape.
 */
export class EnemyView extends CharacterView implements EnemyBody {
    readonly radius: number;
    /** Instance of the model, facing the same way as the collider, its origin on the ground. */
    protected readonly visual;
    /** Scaling of the visual at rest. */
    protected readonly visualScale: number;

    constructor(name: string, readonly appearance: EnemyAppearance, position: Position, presentation: GamePresentation) {
        const { type, radius, scale } = appearance;
        const collider = MeshBuilder.CreateCylinder(name, { height: colliderHeight, diameter: radius * 2, tessellation: 12 }, GameRuntime.scene);
        // The origin is on the ground, like that of the models.
        collider.bakeTransformIntoVertices(Matrix.Translation(0, colliderHeight / 2, 0));
        collider.isVisible = false;
        collider.isPickable = true;
        collider.checkCollisions = true;
        collider.collisionGroup = enemyCollisionGroup;
        collider.collisionMask = ~(enemyCollisionGroup | playerCollisionGroup);
        // Kept just above the ground, whose tiles would otherwise be obstacles.
        collider.ellipsoid = new Vector3(radius * collisionRadiusRatio, 4, radius * collisionRadiusRatio);
        collider.ellipsoidOffset = new Vector3(0, 5, 0);
        collider.position.set(position.x, position.y, position.z);

        const asset = AssetManager.getEnemyAsset(type);
        HitFlashPlugin.enable(asset.mesh);
        const visual = asset.mesh.createInstance(`noproj-${name}`);
        const visualScale = asset.scale * scale;
        // glTF nodes come with a quaternion, which would take over any rotation set in code.
        visual.rotationQuaternion = null;
        visual.parent = collider;
        visual.position.setAll(0);
        visual.scaling.setAll(visualScale);
        visual.receiveShadows = true;
        // Rays and collisions only know the collider.
        visual.isPickable = false;
        visual.checkCollisions = false;
        LightingManager.getInstance().shadowGenerator.addShadowCaster(visual);
        collider.computeWorldMatrix(true);
        visual.computeWorldMatrix(true);

        super(collider, presentation, visual);
        this.radius = radius;
        this.visual = visual;
        this.visualScale = visualScale;
    }

    /** Projectiles leave from the edge of the body. */
    override getShotOrigin(direction: number): Position {
        const { x, z } = this.mesh.position;
        return { x: x + this.radius * Math.sin(direction), y: shotHeight, z: z + this.radius * Math.cos(direction) };
    }

    /** The state is not drawn yet: attacks have no visible announcement. */
    present() {}
}
