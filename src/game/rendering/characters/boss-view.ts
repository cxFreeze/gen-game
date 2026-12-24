import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { BossBody, BossPresentation } from '../../gameplay/enemies/boss/boss-presentation.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager, projectileColors } from '../assets/assets';
import { GroundMarksView } from '../effects/ground-marks-view';
import type { GamePresentation } from '../game-presentation';
import { BossAnimator } from './boss-animator';
import { statusTints } from './enemy-view';
import { JellyPlugin } from './jelly-plugin';
import { maxFrameTime, MonsterView } from './monster-view';

interface PhaseLook {
    readonly color: Color3;
    /** Part of the color of the model that is replaced: the crown and the teeth are tinted too, and must stay readable. */
    readonly minTint: number;
    readonly maxTint: number;
    /** Beats per second. */
    readonly beat: number;
}

/** The model is dark green already: the first phase leaves it alone. */
const phaseLooks: Readonly<Record<BossPresentation['phase'], PhaseLook>> = {
    1: { color: new Color3(0.12, 0.35, 0.12), minTint: 0, maxTint: 0, beat: 0 },
    2: { color: new Color3(0.62, 0.8, 0.08), minTint: 0.3, maxTint: 0.5, beat: 1 },
    3: { color: new Color3(0.9, 0.1, 0.05), minTint: 0.4, maxTint: 0.6, beat: 2.2 },
};
/** Part of the color of an effect in the tint. */
const statusRatio = 0.5;
/** The usual red would not show on a red body. The boss is hit very often, so it stays soft. */
const flashColor = new Color4(1, 0.95, 0.85, 0.45);
/** Reach of the splashes, as a ratio of the radius of what falls. */
const splashReach = 1.4;
/** Splashes of the final burst, and their distance from the center, as a ratio of the radius. */
const burst = { count: 8, distance: 0.8, height: 20, reach: 60 };

/** The King Blob: its phases show in its color, its attacks in its shape and on the ground. */
export class BossView extends MonsterView implements BossBody {
    private readonly animator: BossAnimator;
    private readonly marks: GroundMarksView;
    private readonly tint = new Color4(0, 0, 0, 0);
    /** Seconds. */
    private time = 0;

    constructor(name: string, radius: number, position: Position, presentation: GamePresentation) {
        const asset = AssetManager.getEnemyAsset('kingBlob');
        // Before the instance is created.
        JellyPlugin.enable(asset.mesh);
        super(name, { asset, radius, scale: 1, color: phaseLooks[1].color, flashColor }, position, presentation);
        this.animator = new BossAnimator(this.visual, asset.scale);
        this.marks = new GroundMarksView(name, GameRuntime.scene);
    }

    present(state: BossPresentation) {
        const deltaSeconds = Math.min(maxFrameTime, GameRuntime.scene.getEngine().getDeltaTime() / 1000);
        this.time += deltaSeconds;
        this.animator.update(state, deltaSeconds);
        this.marks.present(state.marks);
        this.updateTint(state);
        this.deathColor = phaseLooks[state.phase].color;
    }

    private updateTint({ phase, status }: BossPresentation) {
        const { color, minTint, maxTint, beat } = phaseLooks[phase];
        const pulse = 0.5 - 0.5 * Math.cos(2 * Math.PI * beat * this.time);
        this.tint.set(color.r, color.g, color.b, minTint + (maxTint - minTint) * pulse);
        if (status) {
            const statusTint = statusTints[status];
            if (this.tint.a === 0) {
                // No hue to mix with.
                this.tint.set(statusTint.r, statusTint.g, statusTint.b, statusTint.a * statusRatio);
            }
            else {
                Color4.LerpToRef(this.tint, statusTint, statusRatio, this.tint);
            }
        }
        this.setTint(this.tint);
    }

    /** A shot shakes the body; an effect that burns or poisons does not. */
    override showDamage(previousHealth: number, currentHealth: number, maxHealth: number, isOverTime = false) {
        if (!isOverTime && currentHealth < previousHealth) {
            this.animator.hit();
        }
        super.showDamage(previousHealth, currentHealth, maxHealth, isOverTime);
    }

    setAirborne(isAirborne: boolean) {
        this.mesh.checkCollisions = !isAirborne;
        this.mesh.isPickable = !isAirborne;
    }

    showSplash({ x, z }: Position, radius: number) {
        this.presentation.impacts.play(new Vector3(x, 2, z), projectileColors.kingBlob, radius * splashReach);
    }

    protected override showHealthBar() {
        // The health of the boss is presented by the HUD.
    }

    override showDeath() {
        this.marks.dispose();
        const { x, z } = this.position;
        for (let index = 0; index < burst.count; index++) {
            const angle = 2 * Math.PI * index / burst.count;
            const distance = this.radius * burst.distance;
            this.presentation.impacts.play(
                new Vector3(x + Math.sin(angle) * distance, burst.height, z + Math.cos(angle) * distance), projectileColors.kingBlob, burst.reach);
        }
        super.showDeath();
    }

    override dispose() {
        this.marks.dispose();
        super.dispose();
    }
}
