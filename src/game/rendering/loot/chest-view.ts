import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Observer } from '@babylonjs/core/Misc/observable.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Nullable } from '@babylonjs/core/types.js';
import type { ChestBody, ChestKind } from '../../gameplay/loot/loot.interface';
import type { PickupAsset } from '../../gameplay/world/asset-types.interface';
import type { Position } from '../../math/position';
import { AssetManager } from '../assets/assets';
import type { ImpactEffects } from '../effects/impact-effects';
import { LightingManager } from '../lighting/lighting';

const assets: Readonly<Record<ChestKind, PickupAsset>> = { wood: 'chestWood', iron: 'chestIron', gold: 'chestGold', boss: 'chestGold' };

const gold = new Color3(1, 0.75, 0.15);
const burstColors: Readonly<Record<ChestKind, Color3>> = { wood: new Color3(0.75, 0.45, 0.2), iron: new Color3(0.6, 0.7, 0.85), gold, boss: gold };
const glowColor = new Color3(1, 0.95, 0.75);
/** A wide burst in the color of the chest, around a smaller, pale one. */
const burstReach = 34;
const glowReach = 18;
/** Seconds. */
const appearanceDuration = 0.4;
const opening = { squashDuration: 0.12, jumpDuration: 0.3, shrinkDuration: 0.2, squash: 0.35, jumpHeight: 9 };

/** A chest that pops out of the ground, then jumps, bursts and vanishes when it opens. */
export class ChestView implements ChestBody {
    private readonly mesh;
    private readonly scale: number;
    private readonly scene: Scene;
    private readonly burstColor: Color3;
    private observer: Nullable<Observer<Scene>> = null;
    private elapsed = 0;

    constructor(id: string, kind: ChestKind, position: Position, private readonly impacts: ImpactEffects) {
        const asset = AssetManager.getPickupAsset(assets[kind]);
        this.scale = asset.scale;
        this.burstColor = burstColors[kind];
        this.mesh = asset.mesh.createInstance(`noproj-${id}`);
        this.scene = this.mesh.getScene();
        this.mesh.isPickable = false;
        this.mesh.checkCollisions = false;
        this.mesh.receiveShadows = true;
        this.mesh.rotationQuaternion = null;
        // Its front faces the camera.
        this.mesh.rotation.set(0, Math.PI, 0);
        this.mesh.position.set(position.x, position.y, position.z);
        LightingManager.getInstance().shadowGenerator.addShadowCaster(this.mesh);
        this.animate(elapsed => this.showAppearance(elapsed));
    }

    open() {
        this.animate(elapsed => this.showOpening(elapsed));
    }

    /** Runs an animation from its start, in place of the current one, until it returns true. */
    private animate(play: (elapsed: number) => boolean) {
        this.stop();
        this.elapsed = 0;
        play(0);
        this.observer = this.scene.onBeforeRenderObservable.add(() => {
            this.elapsed += this.scene.getEngine().getDeltaTime() / 1000;
            if (play(this.elapsed)) {
                this.stop();
            }
        });
    }

    /** Grows past its size, then settles. */
    private showAppearance(elapsed: number): boolean {
        const progress = Math.min(1, elapsed / appearanceDuration);
        const remaining = 1 - progress;
        // Starts just above 0: a null scale has no valid matrix.
        this.setSize(Math.max(0.01, 1 + 2.7 * (-remaining) ** 3 + 1.7 * remaining ** 2), 1);
        return progress >= 1;
    }

    private showOpening(elapsed: number): boolean {
        const { squashDuration, jumpDuration, shrinkDuration, squash, jumpHeight } = opening;
        if (elapsed < squashDuration) {
            this.setSize(1, 1 - squash * elapsed / squashDuration);
            return false;
        }
        const jump = Math.min(1, (elapsed - squashDuration) / jumpDuration);
        this.mesh.position.y = jumpHeight * 4 * jump * (1 - jump);
        if (jump < 1) {
            this.setSize(1, 1 + squash * Math.sin(Math.PI * jump) - squash * (1 - jump) ** 4);
            return false;
        }
        const shrink = Math.min(1, (elapsed - squashDuration - jumpDuration) / shrinkDuration);
        this.setSize(Math.max(0.01, 1 - shrink), 1);
        if (shrink >= 1) {
            this.impacts.play(this.mesh.position, this.burstColor, burstReach);
            this.impacts.play(this.mesh.position, glowColor, glowReach);
            this.dispose();
        }
        return shrink >= 1;
    }

    /** `stretch` changes the height and keeps the volume. */
    private setSize(size: number, stretch: number) {
        const width = this.scale * size / Math.sqrt(stretch);
        this.mesh.scaling.set(width, this.scale * size * stretch, width);
    }

    private stop() {
        this.scene.onBeforeRenderObservable.remove(this.observer);
        this.observer = null;
    }

    dispose() {
        this.stop();
        this.mesh.dispose();
    }
}
