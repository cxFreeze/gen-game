import type { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import type { GG3DAsset } from '../assets/gg-asset';
import type { GamePresentation } from '../game-presentation';
import { LightingManager } from '../lighting/lighting';
import { CharacterView, enemyCollisionGroup, playerCollisionGroup } from './character-view';
import { HitFlashPlugin } from './hit-flash-plugin';

/** A longer frame counts as this many seconds in the animations. */
export const maxFrameTime = 0.1;

const colliderHeight = 10;
const shotHeight = 6;
/** Part of the radius that stops against the scenery, so that big enemies can walk between trees. */
const collisionRadiusRatio = 0.7;
/** Height of the health bar, as a ratio of the height of the model at rest. */
const healthBarHeightRatio = 1.2;

export interface MonsterAppearance {
    readonly asset: Pick<GG3DAsset, 'mesh' | 'scale'>;
    /** Radius of the collider, in world units. */
    readonly radius: number;
    /** Multiplies the scale of the asset. */
    readonly scale: number;
    /** Of its death cloud. */
    readonly color: Color3;
    /** Replaces the red flash of a hit. */
    readonly flashColor?: Color4;
}

/**
 * An invisible cylinder that moves, collides and blocks the view, with the model as its child.
 * Only the visual is animated: nothing in the game depends on its shape.
 */
export abstract class MonsterView extends CharacterView {
    readonly radius: number;
    protected readonly visual: InstancedMesh;
    protected override healthBarHeight: number;

    constructor(name: string, { asset, radius, scale, color, flashColor }: MonsterAppearance, position: Position, presentation: GamePresentation) {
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

        HitFlashPlugin.enable(asset.mesh);
        const visual = asset.mesh.createInstance(`noproj-${name}`);
        // glTF nodes come with a quaternion, which would take over any rotation set in code.
        visual.rotationQuaternion = null;
        visual.parent = collider;
        visual.position.setAll(0);
        visual.scaling.setAll(asset.scale * scale);
        visual.receiveShadows = true;
        // Rays and collisions only know the collider.
        visual.isPickable = false;
        visual.checkCollisions = false;
        LightingManager.getInstance().shadowGenerator.addShadowCaster(visual);
        collider.computeWorldMatrix(true);
        visual.computeWorldMatrix(true);

        super(collider, presentation, visual, flashColor);
        this.radius = radius;
        this.visual = visual;
        // Measured at rest: the bar must not follow the hops.
        this.healthBarHeight = this.measureHealthBarHeight();
        this.deathColor = color;
    }

    /** From the top of the model and of everything it wears. */
    protected measureHealthBarHeight() {
        return (this.visual.getHierarchyBoundingVectors().max.y - this.mesh.position.y) * healthBarHeightRatio;
    }

    /** Projectiles leave from the edge of the body. */
    override getShotOrigin(direction: number): Position {
        const { x, z } = this.mesh.position;
        return { x: x + this.radius * Math.sin(direction), y: shotHeight, z: z + this.radius * Math.cos(direction) };
    }
}
