import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Axis } from '@babylonjs/core/Maths/math.axis.js';
import { Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import type { PickupBody, PickupKind } from '../../gameplay/loot/loot.interface';
import type { PickupAsset } from '../../gameplay/world/asset-types.interface';
import type { Position } from '../../math/position';
import { Random } from '../../math/random';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager } from '../assets/assets';
import type { ImpactEffects } from '../effects/impact-effects';
import { LightingManager } from '../lighting/lighting';

interface PickupLook {
    readonly asset: PickupAsset;
    readonly scale: number;
    /** Leans a thin model back, so that the camera sees its face from above. */
    readonly isTilted: boolean;
    /** Of the sparks when it is collected. */
    readonly color: Color3;
}

const crystalColor = new Color3(0.72, 0.3, 1);
const heartColor = new Color3(1, 0.15, 0.2);
const shieldColor = new Color3(0.25, 0.6, 1);
/** Smaller than those of a projectile. */
const sparkReach = 9;

const looks: Readonly<Record<PickupKind, PickupLook>> = {
    'crystal-1': { asset: 'crystal', scale: 1, isTilted: false, color: crystalColor },
    'crystal-5': { asset: 'crystal', scale: 1.4, isTilted: false, color: crystalColor },
    'crystal-20': { asset: 'crystal', scale: 1.9, isTilted: false, color: crystalColor },
    'half-heart': { asset: 'heart', scale: 0.65, isTilted: true, color: heartColor },
    heart: { asset: 'heart', scale: 1.1, isTilted: true, color: heartColor },
    'shield-shard': { asset: 'shield', scale: 1.1, isTilted: true, color: shieldColor },
    'heart-container': { asset: 'heartContainer', scale: 1.3, isTilted: true, color: heartColor },
};

const tilt = Quaternion.RotationAxis(Axis.X, 35 * Math.PI / 180);
/** Radians per second. */
const spinSpeed = 2.4;
/** Height of the lowest point, then of the bounces, in world units. */
const hover = { height: 2.5, bounce: 2.5, bouncesPerSecond: 1.1 };
/** A longer frame counts as this many seconds. */
const maxFrameTime = 0.1;

/** A small model that spins and bounces where gameplay puts it. */
export class PickupView implements PickupBody {
    private readonly mesh;
    private readonly spin = new Quaternion();
    private readonly orientation = new Quaternion();
    private readonly isTilted: boolean;
    private readonly color: Color3;
    private time: number;

    constructor(id: string, kind: PickupKind, position: Position, private readonly impacts: ImpactEffects) {
        const look = looks[kind];
        const asset = AssetManager.getPickupAsset(look.asset);
        this.isTilted = look.isTilted;
        this.color = look.color;
        // Pickups thrown together do not move as one.
        this.time = Random.randomRange(id, 0, 10);
        this.mesh = asset.mesh.createInstance(`noproj-${id}`);
        this.mesh.isPickable = false;
        this.mesh.checkCollisions = false;
        this.mesh.receiveShadows = false;
        this.mesh.scaling.setAll(asset.scale * look.scale);
        this.mesh.rotationQuaternion = this.orientation;
        LightingManager.getInstance().shadowGenerator.addShadowCaster(this.mesh);
        this.present(position);
    }

    present({ x, y, z }: Position) {
        this.time += Math.min(maxFrameTime, GameRuntime.scene.getEngine().getDeltaTime() / 1000);
        const bounce = Math.abs(Math.sin(Math.PI * hover.bouncesPerSecond * this.time));
        this.mesh.position.set(x, y + hover.height + hover.bounce * bounce, z);
        Quaternion.RotationAxisToRef(Axis.Y, spinSpeed * this.time, this.spin);
        if (this.isTilted) {
            // The model spins first, then leans: the lean always faces the camera.
            tilt.multiplyToRef(this.spin, this.orientation);
        }
        else {
            this.orientation.copyFrom(this.spin);
        }
    }

    showCollection() {
        this.impacts.play(this.mesh.position, this.color, sparkReach);
    }

    dispose() {
        this.mesh.dispose();
    }
}
