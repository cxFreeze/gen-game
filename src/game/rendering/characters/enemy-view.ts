import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { EnemyAppearance, EnemyBody, EnemyPresentation } from '../../gameplay/enemies/enemy-presentation.interface';
import type { StatusKind } from '../../gameplay/combat/status-effects';
import type { EnemyAsset } from '../../gameplay/world/asset-types.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager, projectileColors } from '../assets/assets';
import { TelegraphView } from '../effects/telegraph-view';
import type { GamePresentation } from '../game-presentation';
import { EnemyAnimator } from './enemy-animator';
import { maxFrameTime, MonsterView } from './monster-view';

/** Color of an enemy under an effect; the alpha is the strength of the tint. */
export const statusTints: Readonly<Record<StatusKind, Color4>> = {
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
    blob: { height: 1, forward: 0, scale: 1.3 },
    hopper: { height: 0.72, forward: 0, scale: 0.75 },
    spitter: { height: 1.96, forward: 0, scale: 1.1 },
    // Between the spikes.
    spiker: { height: 1.66, forward: 0, scale: 1.1 },
    // Behind the brow.
    lancer: { height: 1.24, forward: -0.12, scale: 1 },
    // Over the top of the shell.
    brute: { height: 2.85, forward: -0.1, scale: 1.6 },
};

/**
 * Where the shots of a type leave, in the units of its model: ahead of its center and above the ground.
 * The other types shoot from the edge of their body.
 */
const muzzles: Partial<Record<EnemyAsset, { readonly forward: number, readonly height: number }>> = {
    // The tip of its horn.
    lancer: { forward: 2.9, height: 1 },
};

/** An enemy of the world, with its animations, its tints and the mark of its attacks. */
export class EnemyView extends MonsterView implements EnemyBody {
    private readonly animator: EnemyAnimator;
    private readonly telegraph: TelegraphView;
    /** World units per unit of the model. */
    private readonly modelScale: number;

    constructor(name: string, readonly appearance: EnemyAppearance, position: Position, presentation: GamePresentation) {
        const { type, radius, scale, isElite } = appearance;
        const asset = AssetManager.getEnemyAsset(type);
        super(name, { asset, radius, scale, color: projectileColors[type] }, position, presentation);
        if (isElite) {
            EnemyView.addCrown(name, type, this.visual);
            this.healthBarHeight = this.measureHealthBarHeight();
        }
        this.modelScale = asset.scale * scale;
        this.animator = new EnemyAnimator(this.visual, this.modelScale, name, appearance);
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

    override getShotOrigin(direction: number): Position {
        const muzzle = muzzles[this.appearance.type];
        if (!muzzle) {
            return super.getShotOrigin(direction);
        }
        const { x, z } = this.mesh.position;
        const reach = muzzle.forward * this.modelScale;
        return { x: x + reach * Math.sin(direction), y: muzzle.height * this.modelScale, z: z + reach * Math.cos(direction) };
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
