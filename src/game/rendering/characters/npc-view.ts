import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { NpcBody, NpcId } from '../../gameplay/npcs/npc.interface';
import type { Position } from '../../math/position';
import { AssetManager } from '../assets/assets';
import { LightingManager } from '../lighting/lighting';

/** Tops of the models once standing, above the ground, in model units. */
const modelHeights: Readonly<Record<NpcId, number>> = { barnaby: 2.2, ozric: 2.23, berta: 1.83, fred: 2.32, pip: 2.31, rusty: 1.97 };
/** World units between the top of the model and its label. */
const labelMargin = 3;
/** The same for every NPC: the staff or the tail of a model must not widen it. */
const collider = { radius: 7, height: 40 };

/** A villager: its own skinned model, which breathes on the spot, inside a fixed cylinder that stops the player. */
export class NpcView implements NpcBody {
    private readonly mesh: Mesh;
    private readonly collider: Mesh;
    private readonly idle;
    /** Where the label of the NPC goes. */
    readonly labelPosition: Vector3;

    constructor(readonly id: NpcId, position: Position) {
        const asset = AssetManager.getNpcAsset(id);
        this.mesh = asset.mesh.clone(`noproj-npc-${id}`, null, true);
        // The animation puts the feet on the origin, unlike the resting model around which loaded assets pivot.
        this.mesh.setPivotMatrix(Matrix.Identity());
        const { minimum, maximum } = this.mesh.getBoundingInfo().boundingBox;
        const lift = new Vector3(0, -minimum.y, 0);
        this.mesh.setBoundingInfo(new BoundingInfo(minimum.add(lift), maximum.add(lift)));
        this.mesh.rotationQuaternion = null;
        this.mesh.position.set(position.x, position.y, position.z);
        this.mesh.scaling.setAll(asset.scale);
        this.mesh.isVisible = true;
        this.mesh.isPickable = false;
        this.mesh.checkCollisions = false;
        this.mesh.receiveShadows = true;
        LightingManager.getInstance().shadowGenerator.addShadowCaster(this.mesh);

        this.collider = MeshBuilder.CreateCylinder(`noproj-npc-${id}-collider`, { diameter: 2 * collider.radius, height: collider.height, tessellation: 12 }, this.mesh.getScene());
        this.collider.position.set(position.x, position.y, position.z);
        this.collider.isVisible = false;
        // Shots fly through: only the player is stopped.
        this.collider.isPickable = false;
        this.collider.checkCollisions = true;
        this.collider.freezeWorldMatrix();

        this.labelPosition = new Vector3(position.x, position.y + modelHeights[id] * asset.scale + labelMargin, position.z);
        this.idle = asset.animations['Idle'];
        this.idle?.start(true);
    }

    get rotation() {
        return this.mesh.rotation.y;
    }

    set rotation(value: number) {
        this.mesh.rotation.y = value;
    }

    dispose() {
        this.idle?.stop();
        this.mesh.dispose();
        this.collider.dispose();
    }
}
