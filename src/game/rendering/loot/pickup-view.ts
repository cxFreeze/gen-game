import { Axis } from '@babylonjs/core/Maths/math.axis.js';
import { Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import type { PickupBody, PickupKind } from '../../gameplay/loot/loot.interface';
import type { PickupAsset } from '../../gameplay/world/asset-types.interface';
import type { Position } from '../../math/position';
import { Random } from '../../math/random';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager } from '../assets/assets';
import { LightingManager } from '../lighting/lighting';

interface PickupLook {
    readonly asset: PickupAsset;
    readonly scale: number;
    /** Leans a thin model back, so that the camera sees its face from above. */
    readonly isTilted: boolean;
}

const looks: Readonly<Record<PickupKind, PickupLook>> = {
    'crystal-1': { asset: 'crystal', scale: 1, isTilted: false },
    'crystal-5': { asset: 'crystal', scale: 1.4, isTilted: false },
    'crystal-20': { asset: 'crystal', scale: 1.9, isTilted: false },
    'half-heart': { asset: 'heart', scale: 0.65, isTilted: true },
    heart: { asset: 'heart', scale: 1.1, isTilted: true },
    'shield-shard': { asset: 'shield', scale: 1.1, isTilted: true },
    'heart-container': { asset: 'heartContainer', scale: 1.3, isTilted: true },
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
    private time: number;

    constructor(id: string, kind: PickupKind, position: Position) {
        const look = looks[kind];
        const asset = AssetManager.getPickupAsset(look.asset);
        this.isTilted = look.isTilted;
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

    dispose() {
        this.mesh.dispose();
    }
}
