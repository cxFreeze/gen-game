import type { Point2D } from '../../math/geometry';
import { lootConfig } from './loot-config';
import type { ChestBody, ChestKind } from './loot.interface';

/** A chest of the world. It keeps its state while its chunk is not loaded, and opens only once. */
export class Chest implements Point2D {
    private body: ChestBody | null = null;
    private hasOpened = false;
    private appearanceTime = 0;

    constructor(readonly kind: ChestKind, readonly chunk: string, readonly x: number, readonly y: number) {}

    get isOpen() {
        return this.hasOpened;
    }

    /** Closed, in a loaded chunk. */
    get isVisible() {
        return this.body !== null && !this.hasOpened;
    }

    get canOpen() {
        return this.isVisible && this.appearanceTime <= 0;
    }

    /** An open chest never comes back. */
    show(createBody: () => ChestBody) {
        if (!this.body && !this.hasOpened) {
            this.body = createBody();
            this.appearanceTime = lootConfig.chest.appearanceDuration;
        }
    }

    hide() {
        this.body?.dispose();
        this.body = null;
    }

    update(deltaTime: number) {
        this.appearanceTime = Math.max(0, this.appearanceTime - deltaTime);
    }

    /** Returns false when the chest cannot be opened. */
    open(): boolean {
        if (!this.canOpen) {
            return false;
        }
        this.hasOpened = true;
        this.body?.open();
        return true;
    }
}
