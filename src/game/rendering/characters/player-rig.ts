import type { Bone } from '@babylonjs/core/Bones/bone.js';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { PlayerPresentation, RifleAccessory } from '../../gameplay/characters/character-body.interface';
import { MathUtils } from '../../math/math';
import type { Position } from '../../math/position';
import { MuzzleFlash } from '../effects/muzzle-flash';
import { RifleAccessories } from './rifle-accessories';

// Settings, to adjust by eye. The model faces +Z, with +Y up; its units are 13 times larger than the world's.

/** These bones share the rotation toward the aim equally. */
const torsoBones = ['mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2'];
const headBones = ['mixamorig:Neck', 'mixamorig:Head'];
const handBone = 'mixamorig:RightHand';
/** Largest rotations from the body, on each side. The torso only covers the time the body takes to face the aim. */
const maxHeadAngle = 70 * Math.PI / 180;
const maxTorsoAngle = 100 * Math.PI / 180;
/** Part of the remaining angle covered per second, as an exponential rate: higher is faster. */
const torsoTurnRate = 20;
const headTurnRate = 15;
/** Seconds to let go of the pose when a roll starts, and to take it back afterwards: a roll turns the whole body over. */
const rollFadeOut = 0.05;
const rollFadeIn = 0.15;
/** Backward move of the rifle along its barrel, in model units. */
const recoilDistance = 0.12;
/** Backward tilt of the torso, away from the aim. */
const recoilTilt = 4 * Math.PI / 180;
/** Seconds. */
const recoilDuration = 0.12;
/** Transform of the rifle in the hand bone, for a rifle whose origin is its grip and whose barrel follows +Z. */
const riflePosition = new Vector3(0, 0.088, 0);
const rifleRotation = new Quaternion(-0.6930953, 0.012123, 0.7070029, 0.1400677);
/** End of the barrel, in the rifle's space. */
const muzzlePosition = new Vector3(0, 0.078, 0.965);

const up = Vector3.Up();
const clampAngle = (angle: number, limit: number) => Math.max(-limit, Math.min(limit, angle));

interface Joint {
    readonly bone: Bone;
    readonly node: TransformNode;
    /** Rotation given by the animation, without the rig. */
    animatedRotation: Quaternion | null;
}

function getJoint(mesh: AbstractMesh, name: string): Joint {
    const bone = mesh.skeleton?.bones.find(candidate => candidate.name === name);
    const node = bone?.getTransformNode();
    if (!bone || !node) {
        throw new Error(`The player model has no ${name} bone`);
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
function rotateInModel(joint: Joint, rotation: Quaternion) {
    const parent = getParentRotation(joint.bone);
    const local = joint.node.rotationQuaternion ?? Quaternion.Identity();
    joint.node.rotationQuaternion = parent.conjugate().multiply(rotation).multiply(parent).multiply(local);
}

/**
 * Puts the rifle in the player's right hand. The bone alone is not enough: bones ignore the transform of the mesh
 * they deform, so `attachToBone` also takes this mesh.
 */
export function attachRifle(rifle: AbstractMesh, playerMesh: AbstractMesh) {
    // Loaded assets pivot around their base.
    rifle.setPivotMatrix(Matrix.Identity());
    rifle.position.copyFrom(riflePosition);
    rifle.rotationQuaternion = rifleRotation.clone();
    rifle.scaling.setAll(1);
    rifle.attachToBone(getJoint(playerMesh, handBone).bone, playerMesh);
}

/** Aims the player's torso, head and rifle on top of the current animation, and plays the recoil. */
export class PlayerRig {
    private readonly scene;
    private readonly torso;
    private readonly head;
    private readonly flash;
    private readonly accessories;
    private shownAccessories: readonly RifleAccessory[] = [];
    private readonly recoilOffset = Vector3.Zero();
    private readonly beforeAnimations;
    private readonly afterAnimations;
    private torsoAngle = 0;
    private headAngle = 0;
    private torsoTarget = 0;
    private headTarget = 0;
    private bodyDirection: number;
    private isRolling = false;
    /** From 0, during a roll, to 1: part of the angles that is applied. */
    private weight = 1;
    private recoilTime = 0;

    constructor(private readonly playerMesh: AbstractMesh, private readonly rifle: AbstractMesh) {
        this.scene = playerMesh.getScene();
        this.bodyDirection = playerMesh.rotation.y;
        this.torso = torsoBones.map(name => getJoint(playerMesh, name));
        this.head = headBones.map(name => getJoint(playerMesh, name));
        attachRifle(rifle, playerMesh);
        this.flash = new MuzzleFlash(rifle, muzzlePosition);
        this.accessories = new RifleAccessories(rifle);
        // Animations must start from their own pose: they blend from the current one when they change.
        this.beforeAnimations = this.scene.onBeforeAnimationsObservable.add(() => this.restoreAnimatedPose());
        this.afterAnimations = this.scene.onAfterAnimationsObservable.add(() => this.applyPose());
    }

    update(state: PlayerPresentation) {
        this.shownAccessories = state.rifleAccessories;
        const bodyDirection = this.playerMesh.rotation.y;
        // The angles are relative to the body: when it turns, they change the other way, so that the head
        // and an aimed rifle keep their direction instead of swinging with it.
        const bodyTurn = MathUtils.angleDifference(this.bodyDirection, bodyDirection);
        this.bodyDirection = bodyDirection;
        this.headAngle = clampAngle(this.headAngle - bodyTurn, maxHeadAngle);
        if (state.isAiming) {
            this.torsoAngle = clampAngle(this.torsoAngle - bodyTurn, maxTorsoAngle);
        }
        const aimAngle = MathUtils.angleDifference(bodyDirection, state.aimDirection);
        this.isRolling = state.isRolling;
        this.torsoTarget = state.isAiming ? clampAngle(aimAngle, maxTorsoAngle) : 0;
        this.headTarget = clampAngle(aimAngle, maxHeadAngle);
        if (state.hasFired) {
            // The rifle already points where the shot leaves.
            this.torsoAngle = this.torsoTarget;
            this.recoilTime = recoilDuration;
            this.flash.play();
        }
    }

    /** World position of the muzzle once the torso points in this direction. */
    getMuzzlePosition(direction: number): Position {
        this.playerMesh.computeWorldMatrix(true);
        const muzzle = Vector3.TransformCoordinates(muzzlePosition, this.rifle.computeWorldMatrix(true));
        const turn = MathUtils.angleDifference(this.playerMesh.rotation.y, direction) - this.torsoAngle * this.weight;
        const { x, z } = this.playerMesh.position;
        const offsetX = muzzle.x - x;
        const offsetZ = muzzle.z - z;
        return {
            x: x + offsetX * Math.cos(turn) + offsetZ * Math.sin(turn),
            y: muzzle.y,
            z: z - offsetX * Math.sin(turn) + offsetZ * Math.cos(turn),
        };
    }

    private restoreAnimatedPose() {
        for (const joint of [...this.torso, ...this.head]) {
            if (joint.animatedRotation) {
                joint.node.rotationQuaternion = joint.animatedRotation;
            }
        }
    }

    private applyPose() {
        const deltaSeconds = this.scene.getEngine().getDeltaTime() / 1000;
        for (const joint of [...this.torso, ...this.head]) {
            joint.animatedRotation = joint.node.rotationQuaternion;
        }
        this.weight = Math.max(0, Math.min(1, this.weight + (this.isRolling ? -deltaSeconds / rollFadeOut : deltaSeconds / rollFadeIn)));
        this.torsoAngle += (this.torsoTarget - this.torsoAngle) * (1 - Math.exp(-torsoTurnRate * deltaSeconds));
        this.headAngle += (this.headTarget - this.headAngle) * (1 - Math.exp(-headTurnRate * deltaSeconds));
        const recoil = (this.recoilTime / recoilDuration) ** 2;
        const torsoAngle = this.torsoAngle * this.weight;
        const headAngle = this.headAngle * this.weight;

        if (this.weight > 0) {
            const torsoTurn = Quaternion.RotationAxis(up, torsoAngle / this.torso.length);
            this.torso.forEach(joint => rotateInModel(joint, torsoTurn));
            // The head follows the torso, so it only turns by the difference.
            const headTurn = Quaternion.RotationAxis(up, (headAngle - torsoAngle) / this.head.length);
            this.head.forEach(joint => rotateInModel(joint, headTurn));
        }
        if (recoil > 0) {
            const aimRight = new Vector3(Math.cos(torsoAngle), 0, -Math.sin(torsoAngle));
            rotateInModel(this.torso[0], Quaternion.RotationAxis(aimRight, -recoilTilt * recoil));
        }
        this.recoilOffset.set(0, 0, -recoilDistance * recoil);
        this.recoilOffset.rotateByQuaternionToRef(rifleRotation, this.rifle.position);
        this.rifle.position.addInPlace(riflePosition);
        this.recoilTime = Math.max(0, this.recoilTime - deltaSeconds);

        // The rifle is not a child of the player's mesh, so it does not disappear with it by itself.
        const isVisible = this.playerMesh.isVisible && this.playerMesh.isEnabled();
        this.rifle.isVisible = isVisible;
        this.accessories.update(this.shownAccessories, isVisible);
        this.flash.update(deltaSeconds, isVisible);
    }

    dispose() {
        this.scene.onBeforeAnimationsObservable.remove(this.beforeAnimations);
        this.scene.onAfterAnimationsObservable.remove(this.afterAnimations);
        this.restoreAnimatedPose();
        this.flash.dispose();
        this.accessories.dispose();
        this.rifle.dispose();
    }
}
