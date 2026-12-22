import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';

export const poseKeys = ['width', 'height', 'depth', 'lift', 'shift', 'pitch', 'roll'] as const;
/** Scaling of a body on each axis, then its offsets and its angles. */
export type Pose = Record<typeof poseKeys[number], number>;

export const createPose = (): Pose => ({ width: 1, height: 1, depth: 1, lift: 0, shift: 0, pitch: 0, roll: 0 });

/** Shapes a model. `size` multiplies the offsets, `spin` turns the body on itself. */
export function applyPose(visual: AbstractMesh, pose: Pose, visualScale: number, size = 1, spin = 0) {
    visual.scaling.set(visualScale * pose.width, visualScale * pose.height, visualScale * pose.depth);
    // Springs may go below the ground.
    visual.position.set(pose.shift * size, Math.max(0, pose.lift) * size, 0);
    visual.rotation.set(pose.pitch, spin, pose.roll);
}
