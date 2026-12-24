import type { Bone } from '@babylonjs/core/Bones/bone.js';
import { Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';

export interface Joint {
    readonly bone: Bone;
    readonly node: TransformNode;
    /** Rotation given by the animation, without the overlay. */
    animatedRotation: Quaternion | null;
}

export function getJoint(mesh: AbstractMesh, name: string): Joint {
    const bone = mesh.skeleton?.bones.find(candidate => candidate.name === name);
    const node = bone?.getTransformNode();
    if (!bone || !node) {
        throw new Error(`The model has no ${name} bone`);
    }
    return { bone, node, animatedRotation: null };
}

/** Rotation of a bone's parent in the model's space. */
function getParentRotation(bone: Bone): Quaternion {
    let rotation = Quaternion.Identity();
    for (let parent = bone.getParent(); parent; parent = parent.getParent()) {
        const local = parent.getTransformNode()?.rotationQuaternion;
        if (local) {
            rotation = local.multiply(rotation);
        }
    }
    return rotation;
}

/** Turns a joint around an axis of the model, whatever the orientation of its own axes. */
export function rotateInModel(joint: Joint, rotation: Quaternion) {
    const parent = getParentRotation(joint.bone);
    const local = joint.node.rotationQuaternion ?? Quaternion.Identity();
    joint.node.rotationQuaternion = parent.conjugate().multiply(rotation).multiply(parent).multiply(local);
}

/**
 * Lets code turn some bones on top of the animations of a glTF skeleton, whose bones copy the nodes that the animations write.
 * Before the animations, it gives the nodes back the pose they had received, so that blending never starts from a turned pose;
 * after them, and before the skeleton is computed, it calls `apply`, which turns the joints.
 */
export class BoneOverlay {
    private readonly beforeAnimations;
    private readonly afterAnimations;

    constructor(private readonly scene: Scene, private readonly joints: readonly Joint[], apply: (deltaSeconds: number) => void) {
        this.beforeAnimations = scene.onBeforeAnimationsObservable.add(() => this.restoreAnimatedPose());
        this.afterAnimations = scene.onAfterAnimationsObservable.add(() => {
            for (const joint of joints) {
                joint.animatedRotation = joint.node.rotationQuaternion;
            }
            apply(scene.getEngine().getDeltaTime() / 1000);
        });
    }

    private restoreAnimatedPose() {
        for (const joint of this.joints) {
            if (joint.animatedRotation) {
                joint.node.rotationQuaternion = joint.animatedRotation;
            }
        }
    }

    dispose() {
        this.scene.onBeforeAnimationsObservable.remove(this.beforeAnimations);
        this.scene.onAfterAnimationsObservable.remove(this.afterAnimations);
        this.restoreAnimatedPose();
    }
}
