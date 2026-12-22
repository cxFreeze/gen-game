import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { EnemyAppearance, EnemyBody, EnemyPresentation } from '../../gameplay/enemies/enemy-presentation.interface';
import type { StatusKind } from '../../gameplay/combat/status-effects';
import type { EnemyAsset } from '../../gameplay/world/asset-types.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager, projectileColors } from '../assets/assets';
import { TelegraphView } from '../effects/telegraph-view';
import type { GamePresentation } from '../game-presentation';
import { LightingManager } from '../lighting/lighting';
import { CharacterView, enemyCollisionGroup, playerCollisionGroup } from './character-view';
import { EnemyAnimator } from './enemy-animator';
import { HitFlashPlugin } from './hit-flash-plugin';

const colliderHeight = 10;
const shotHeight = 6;
/** Part of the radius that stops against the scenery, so that big enemies can walk between trees. */
const collisionRadiusRatio = 0.7;
/** Height of the health bar, as a ratio of the height of the model at rest. */
const healthBarHeightRatio = 1.2;
/** A longer frame counts as this many seconds in the animations. */
const maxFrameTime = 0.1;

/** Color of an enemy under an effect; the alpha is the strength of the tint. */
const statusTints: Readonly<Record<StatusKind, Color4>> = {
    freeze: new Color4(0.6, 0.9, 1, 0.75),
    burn: new Color4(1, 0.42, 0.02, 0.5),
    poison: new Color4(0.25, 0.8, 0.1, 0.5),
    frost: new Color4(0.5, 0.8, 1, 0.45),
};

interface CrownPlacement {
    /** Height of the base and shift toward the front, in the units of the model. */
    readonly height: number;
    readonly forward: number;
    readonly scale: number;
}

/** The crown is an open ring: its base sinks a little into the head, so that nothing shows under it. */
const crownPlacements: Readonly<Record<EnemyAsset, CrownPlacement>> = {
    blob: { height: 1.02, forward: 0, scale: 1.3 },
    hopper: { height: 0.72, forward: 0, scale: 0.75 },
    spitter: { height: 1.96, forward: 0, scale: 1.1 },
    // Between the spikes.
    spiker: { height: 1.66, forward: 0, scale: 1.1 },
    // Around the pointed head, which sticks out of it.
    lancer: { height: 2.8, forward: 0, scale: 0.9 },
    // Over the top of the shell.
    brute: { height: 2.85, forward: -0.1, scale: 1.6 },
};

/**
 * An invisible cylinder that moves, collides and blocks the view, with the model as its child.
 * Only the visual is animated: nothing in the game depends on its shape.
 */
export class EnemyView extends CharacterView implements EnemyBody {
    readonly radius: number;
    protected override readonly healthBarHeight: number;
    protected override readonly deathColor;
    private readonly animator: EnemyAnimator;
    private readonly telegraph: TelegraphView;

    constructor(name: string, readonly appearance: EnemyAppearance, position: Position, presentation: GamePresentation) {
        const { type, radius, scale, isElite } = appearance;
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
        if (isElite) {
            EnemyView.addCrown(name, type, visual);
        }
        LightingManager.getInstance().shadowGenerator.addShadowCaster(visual);
        collider.computeWorldMatrix(true);
        visual.computeWorldMatrix(true);

        super(collider, presentation, visual);
        this.radius = radius;
        // Measured once: the bar must not follow the hops.
        this.healthBarHeight = (visual.getHierarchyBoundingVectors().max.y - position.y) * healthBarHeightRatio;
        this.deathColor = projectileColors[type];
        this.animator = new EnemyAnimator(visual, visualScale, name, appearance);
        this.telegraph = new TelegraphView(name, GameRuntime.scene);
    }

    /** A child of the model, so it follows its animations. */
    private static addCrown(name: string, type: EnemyAsset, visual: AbstractMesh) {
        const { height, forward, scale } = crownPlacements[type];
        const crown = AssetManager.getWorldAsset('eliteCrown').mesh.createInstance(`noproj-${name}-crown`);
        crown.rotationQuaternion = null;
        crown.parent = visual;
        crown.position.set(0, height, forward);
        crown.scaling.setAll(scale);
        crown.receiveShadows = true;
        crown.isPickable = false;
        crown.checkCollisions = false;
    }

    /** Projectiles leave from the edge of the body. */
    override getShotOrigin(direction: number): Position {
        const { x, z } = this.mesh.position;
        return { x: x + this.radius * Math.sin(direction), y: shotHeight, z: z + this.radius * Math.cos(direction) };
    }

    present(state: EnemyPresentation) {
        const deltaSeconds = Math.min(maxFrameTime, GameRuntime.scene.getEngine().getDeltaTime() / 1000);
        // A frozen enemy keeps its shape.
        this.animator.update(state, state.status === 'freeze' ? 0 : deltaSeconds);
        this.setTint(state.status && statusTints[state.status]);
        this.telegraph.present(state.attack, this.position, this.radius);
    }

    showRecovery() {
        this.hideHealthBar();
    }

    override showDeath() {
        this.telegraph.dispose();
        super.showDeath();
    }

    override dispose() {
        this.telegraph.dispose();
        super.dispose();
    }
}
