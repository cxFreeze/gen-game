import { Bone } from '@babylonjs/core/Bones/bone.js';
import { Skeleton } from '@babylonjs/core/Bones/skeleton.js';
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';

const boneNames = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'RightHand'];

/** A box with the bones that the player's rig drives, each linked to a node as in a glTF model. */
export function createDuckModel(scene, size = {}) {
    const mesh = MeshBuilder.CreateBox('player-model', size, scene);
    const skeleton = new Skeleton('duck', 'duck', scene);
    let parentBone = null;
    let parentNode = null;
    for (const name of boneNames) {
        const bone = new Bone(`mixamorig:${name}`, skeleton, parentBone, Matrix.Identity());
        const node = new TransformNode(`mixamorig:${name}`, scene);
        node.parent = parentNode;
        node.rotationQuaternion = Quaternion.Identity();
        bone.linkTransformNode(node);
        parentBone = bone;
        parentNode = node;
    }
    mesh.skeleton = skeleton;
    return mesh;
}

export function createRifleModel(scene) {
    return MeshBuilder.CreateBox('rifle-model', { width: 0.1, height: 0.3, depth: 1.3 }, scene);
}
