import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { RifleAccessory } from '../../gameplay/characters/character-body.interface';

/** A simple shape in the space of the rifle: origin at the grip, barrel along +Z, top along +Y. */
interface Part {
    /** A tube lies along the barrel, with its diameter as width; a block is a box. */
    readonly shape: 'tube' | 'block';
    readonly width: number;
    readonly length: number;
    /** Of a block only; by default, its width. */
    readonly height?: number;
    readonly position: readonly [x: number, y: number, z: number];
    readonly color: Color4;
}

const iron = new Color4(0.26, 0.27, 0.3, 1);
const darkIron = new Color4(0.13, 0.13, 0.16, 1);
const glass = new Color4(0.45, 0.8, 0.95, 1);
const tubeSides = 8;

/** On the left of the rifle, away from both hands. */
function createCanister(color: Color4): Part[] {
    return [
        { shape: 'tube', width: 0.13, length: 0.24, position: [0.115, 0.1, 0.12], color },
        { shape: 'tube', width: 0.08, length: 0.05, position: [0.115, 0.1, 0.26], color: darkIron },
        { shape: 'block', width: 0.08, height: 0.03, length: 0.05, position: [0.05, 0.1, 0.12], color: darkIron },
    ];
}

const accessoryParts: Readonly<Record<RifleAccessory, readonly Part[]>> = {
    // Along the first barrel, a little shorter.
    'second-barrel': [
        { shape: 'tube', width: 0.075, length: 0.64, position: [-0.082, 0.078, 0.61], color: iron },
        { shape: 'tube', width: 0.095, length: 0.05, position: [-0.082, 0.078, 0.92], color: darkIron },
        { shape: 'block', width: 0.09, height: 0.03, length: 0.05, position: [-0.045, 0.078, 0.42], color: darkIron },
        { shape: 'block', width: 0.09, height: 0.03, length: 0.05, position: [-0.045, 0.078, 0.78], color: darkIron },
    ],
    // Above the sight, on two mounts.
    scope: [
        { shape: 'tube', width: 0.075, length: 0.34, position: [0, 0.205, 0.2], color: darkIron },
        { shape: 'tube', width: 0.11, length: 0.08, position: [0, 0.205, 0.38], color: darkIron },
        { shape: 'tube', width: 0.085, length: 0.02, position: [0, 0.205, 0.425], color: glass },
        { shape: 'block', width: 0.03, height: 0.08, length: 0.04, position: [0, 0.145, 0.12], color: iron },
        { shape: 'block', width: 0.03, height: 0.08, length: 0.04, position: [0, 0.145, 0.28], color: iron },
    ],
    'fire-canister': createCanister(new Color4(1, 0.42, 0.06, 1)),
    'poison-canister': createCanister(new Color4(0.35, 0.8, 0.15, 1)),
    'ice-canister': createCanister(new Color4(0.55, 0.85, 1, 1)),
};

function createPart({ shape, width, length, height = width, position: [x, y, z], color }: Part, scene: Scene): Mesh {
    const mesh = shape === 'block'
        ? MeshBuilder.CreateBox('accessory-part', { width, height, depth: length, faceColors: Array.from({ length: 6 }, () => color) }, scene)
        : MeshBuilder.CreateCylinder('accessory-part', { diameter: width, height: length, tessellation: tubeSides, faceColors: [color, color, color] }, scene);
    if (shape === 'tube') {
        mesh.rotation.x = Math.PI / 2;
    }
    mesh.position.set(x, y, z);
    return mesh;
}

/** What the items add to the rifle. Every accessory is built once, as one mesh with vertex colors, then shown or hidden. */
export class RifleAccessories {
    private readonly material;
    private readonly meshes = new Map<RifleAccessory, Mesh>();

    constructor(private readonly rifle: AbstractMesh) {
        this.material = new StandardMaterial('rifle-accessory-material', rifle.getScene());
        this.material.specularColor = Color3.Black();
        this.addMesh('second-barrel');
        this.addMesh('scope');
        this.addMesh('fire-canister');
        this.addMesh('poison-canister');
        this.addMesh('ice-canister');
    }

    private addMesh(accessory: RifleAccessory) {
        const mesh = Mesh.MergeMeshes(accessoryParts[accessory].map(part => createPart(part, this.rifle.getScene())), true);
        if (!mesh) {
            return;
        }
        mesh.name = `noproj-rifle-${accessory}`;
        mesh.material = this.material;
        mesh.parent = this.rifle;
        mesh.isPickable = false;
        mesh.isVisible = false;
        this.meshes.set(accessory, mesh);
    }

    /** The visibility of a mesh does not pass to its children. */
    update(accessories: readonly RifleAccessory[], isRifleVisible: boolean) {
        for (const [accessory, mesh] of this.meshes) {
            mesh.isVisible = isRifleVisible && accessories.includes(accessory);
        }
    }

    dispose() {
        this.meshes.forEach(mesh => mesh.dispose());
        this.material.dispose();
    }
}
