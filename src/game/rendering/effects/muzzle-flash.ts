import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';

/** Seconds. */
const flashDuration = 0.05;
/** In the units of the weapon model. */
const flashWidth = 0.14;
const flashLength = 0.3;
const flashColor = new Color3(1, 0.85, 0.35);

/** A short bright burst at the end of a weapon, which carries it. */
export class MuzzleFlash {
    private readonly mesh;
    private readonly material;
    private remainingTime = 0;

    constructor(weapon: AbstractMesh, position: Vector3) {
        const scene = weapon.getScene();
        this.material = new StandardMaterial('muzzle-flash-material', scene);
        this.material.disableLighting = true;
        this.material.emissiveColor = flashColor;
        // An octahedron stretched along the barrel.
        this.mesh = MeshBuilder.CreatePolyhedron('noproj-muzzle-flash', { type: 1, sizeX: flashWidth, sizeY: flashWidth, sizeZ: flashLength }, scene);
        this.mesh.material = this.material;
        this.mesh.parent = weapon;
        this.mesh.position.copyFrom(position);
        this.mesh.isPickable = false;
        this.mesh.isVisible = false;
    }

    play() {
        this.remainingTime = flashDuration;
        this.mesh.rotation.z = Math.random() * Math.PI;
    }

    /** Call once per drawn frame: a flash shorter than a frame is still seen once. */
    update(deltaSeconds: number, isWeaponVisible: boolean) {
        this.mesh.isVisible = this.remainingTime > 0 && isWeaponVisible;
        this.remainingTime -= deltaSeconds;
    }

    dispose() {
        this.mesh.dispose();
        this.material.dispose();
    }
}
