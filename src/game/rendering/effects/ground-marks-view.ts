import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { BossGroundMark } from '../../gameplay/enemies/boss/boss-presentation.interface';
import { AssetManager } from '../assets/assets';
import { createCircleShape, createMarkMesh, markHeight } from './telegraph-view';

/** Opacities. The edge shows the whole area at once, and the disc fills it until the impact. */
const edge = { thickness: 0.1, opacity: 0.55 };
const fill = { startOpacity: 0.25, endOpacity: 0.45 };
/** The disc is just above the edge. */
const fillHeight = 0.1;
/** A drop shows for the last part of its announcement. Sizes are world units. */
const falling = { start: 0.5, height: 190, width: 9, length: 16 };

interface MarkSlot {
    readonly edge: Mesh;
    readonly fill: Mesh;
    readonly drop: ReturnType<Mesh['createInstance']>;
}

/** The circles where something is about to fall. Their meshes are hidden, then reused by the next circles. */
export class GroundMarksView {
    private readonly slots: MarkSlot[] = [];

    constructor(private readonly name: string, private readonly scene: Scene) {}

    present(marks: readonly BossGroundMark[]) {
        while (this.slots.length < marks.length) {
            this.slots.push(this.createSlot(this.slots.length));
        }
        this.slots.forEach((slot, index) => this.presentSlot(slot, marks.at(index)));
    }

    private presentSlot(slot: MarkSlot, mark: BossGroundMark | undefined) {
        const hasDrop = !!mark?.hasDrop && mark.progress >= falling.start;
        slot.edge.isVisible = slot.fill.isVisible = !!mark;
        slot.drop.isVisible = hasDrop;
        if (!mark) {
            return;
        }
        const { position: { x, z }, radius, progress } = mark;
        slot.edge.position.set(x, markHeight, z);
        slot.edge.scaling.set(radius, 1, radius);
        slot.edge.visibility = edge.opacity;
        // Starts just above 0: a null scale has no valid matrix.
        const size = Math.max(0.01, radius * progress);
        slot.fill.position.set(x, markHeight + fillHeight, z);
        slot.fill.scaling.set(size, 1, size);
        slot.fill.visibility = fill.startOpacity + (fill.endOpacity - fill.startOpacity) * progress;
        if (hasDrop) {
            slot.drop.position.set(x, falling.height * (1 - progress) / (1 - falling.start) + falling.length / 2, z);
        }
    }

    private createSlot(index: number): MarkSlot {
        const drop = AssetManager.getProjectile('kingBlob').createInstance(`noproj-drop-${this.name}-${index}`);
        drop.isPickable = false;
        drop.scaling.set(falling.width, falling.length, falling.width);
        return {
            edge: createMarkMesh(`${this.name}-edge${index}`, this.scene, createCircleShape(1 - edge.thickness)),
            fill: createMarkMesh(`${this.name}-fill${index}`, this.scene, createCircleShape(0)),
            drop,
        };
    }

    dispose() {
        for (const slot of this.slots) {
            slot.edge.dispose();
            slot.fill.dispose();
            slot.drop.dispose();
        }
        this.slots.length = 0;
    }
}
