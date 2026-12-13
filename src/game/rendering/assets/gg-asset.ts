import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { SpriteManager } from '@babylonjs/core/Sprites/spriteManager.js';

export type AssetKind = 'ground' | 'item' | 'sprite' | 'player';

/** World placement and size settings shared by every asset. */
export interface AssetSettings {
    type?: AssetKind;
    scale?: number;
    /** World size covered by the asset, for ground tiles and sprites. */
    width?: number;
    height?: number;
    /** Size of the grid cell reserved for one asset when the world is filled. */
    safeZone?: number;
    displacementRatio?: number;
    sizeRatio?: number;
    maxVerticalDisplacement?: number;
}

export interface Asset3DSettings extends AssetSettings {
    /** Never moves once placed: its world matrix and materials are frozen. */
    isStatic?: boolean;
    isPickable?: boolean;
    /** Characters walk through it and other assets may overlap it. */
    ignoreCollisions?: boolean;
    castsShadow?: boolean;
    /** Default rotation around the vertical axis, in radians. */
    rotation?: number;
    /** Ratio of the model footprint used for a box collider; without it, collisions use the model itself. */
    colliderSize?: number;
}

/** Source meshes stay in the scene; keeping them far below the ground keeps them out of collisions and rays. */
const hiddenSourceY = -250;

export abstract class GGAsset {
    readonly type: AssetKind;
    readonly scale: number;
    readonly width: number;
    readonly height: number;
    readonly safeZone: number;
    readonly displacementRatio: number;
    readonly sizeRatio: number;
    readonly maxVerticalDisplacement: number;

    constructor(readonly name: string, settings: AssetSettings) {
        this.type = settings.type ?? 'item';
        this.scale = settings.scale ?? 1;
        this.width = settings.width ?? 0;
        this.height = settings.height ?? 0;
        this.safeZone = settings.safeZone ?? 0;
        this.displacementRatio = settings.displacementRatio ?? 0;
        this.sizeRatio = settings.sizeRatio ?? 0;
        this.maxVerticalDisplacement = settings.maxVerticalDisplacement ?? 0;
    }
}

export class GG3DAsset extends GGAsset {
    readonly isStatic: boolean;
    readonly isPickable: boolean;
    readonly ignoreCollisions: boolean;
    readonly checkCollisions: boolean;
    readonly castsShadow: boolean;
    readonly rotation: number;
    readonly collider: Mesh | undefined;
    readonly sizeX: number;
    readonly sizeY: number;
    readonly sizeZ: number;
    readonly animations: Readonly<Record<string, AnimationGroup>>;

    constructor(name: string, readonly mesh: Mesh, settings: Asset3DSettings = {}, animations: readonly AnimationGroup[] = []) {
        super(name, settings);
        this.isStatic = settings.isStatic ?? false;
        this.isPickable = settings.isPickable ?? true;
        this.ignoreCollisions = settings.ignoreCollisions ?? false;
        this.castsShadow = settings.castsShadow ?? true;
        this.rotation = settings.rotation ?? 0;
        this.animations = Object.fromEntries(animations.map(animation => [animation.name, animation]));

        const boundingBox = mesh.getBoundingInfo().boundingBox;
        this.sizeX = boundingBox.maximumWorld.x - boundingBox.minimumWorld.x;
        this.sizeY = boundingBox.maximumWorld.y - boundingBox.minimumWorld.y;
        this.sizeZ = boundingBox.maximumWorld.z - boundingBox.minimumWorld.z;

        if (settings.colliderSize !== undefined) {
            this.collider = this.createCollider(settings.colliderSize);
        }
        // With a box collider, the box blocks characters instead of the model.
        this.checkCollisions = !this.ignoreCollisions && !this.collider;

        mesh.isVisible = false;
        mesh.isPickable = this.isPickable;
        mesh.checkCollisions = this.checkCollisions;
        mesh.receiveShadows = true;
        mesh.alwaysSelectAsActiveMesh = false;
        mesh.setPivotPoint(new Vector3(0, boundingBox.minimum.y, 0));
        mesh.position.y = hiddenSourceY;

        if (this.isStatic) {
            this.freezeMaterials();
        }
    }

    private createCollider(sizeAdjust: number): Mesh {
        const boundingBox = this.mesh.getBoundingInfo().boundingBox;
        const collider = MeshBuilder.CreateBox(`${this.name}-collider`, { width: 1, height: 1, depth: 1 }, this.mesh.getScene());
        collider.scaling = new Vector3(this.sizeX * sizeAdjust, this.sizeY, this.sizeZ * sizeAdjust);
        collider.position = boundingBox.centerWorld.clone();
        collider.isVisible = false;
        return collider;
    }

    private freezeMaterials() {
        const material = this.mesh.material;
        const materials = material instanceof MultiMaterial ? [material, ...material.subMaterials] : [material];
        for (const staticMaterial of materials) {
            staticMaterial?.freeze();
        }
    }
}

export class GGSpriteAsset extends GGAsset {
    constructor(name: string, readonly sprite: SpriteManager, settings: AssetSettings = {}) {
        super(name, { ...settings, type: 'sprite' });
    }
}
