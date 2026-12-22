import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { NpcView } from '../characters/npc-view';
import type { WorldAnchor } from './world-anchor.interface';

const isOnScreen = (ratio: number) => ratio >= 0 && ratio <= 1;

/** Projects the labels of the NPCs on the screen. The ones out of the view are left out. */
export function getWorldAnchors(npcs: Iterable<NpcView>, camera: Camera): WorldAnchor[] {
    const transform = camera.getTransformationMatrix();
    const anchors: WorldAnchor[] = [];
    for (const { id, labelPosition } of npcs) {
        const projected = Vector3.TransformCoordinates(labelPosition, transform);
        const x = (1 + projected.x) / 2;
        const y = (1 - projected.y) / 2;
        // A point behind the camera lands beyond the far limit of the view, which is 1.
        if (projected.z < 1 && isOnScreen(x) && isOnScreen(y)) {
            anchors.push({ npc: id, x, y });
        }
    }
    return anchors;
}
