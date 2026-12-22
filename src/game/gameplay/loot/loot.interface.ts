import type { Position } from '../../math/position';

/** Something on the ground. Crystals are named after their value. */
export type PickupKind = 'crystal-1' | 'crystal-5' | 'crystal-20' | 'half-heart' | 'heart' | 'shield-shard' | 'heart-container';

export type ChestKind = 'wood' | 'iron' | 'gold' | 'boss';

export interface PickupBody {
    /** Called on every frame. The height is that of a pickup thrown in the air, 0 on the ground. */
    present(position: Position): void;
    /** The player has just collected it; `dispose` follows. */
    showCollection(): void;
    dispose(): void;
}

export interface ChestBody {
    /** Plays the opening, after which the chest disappears by itself. */
    open(): void;
    dispose(): void;
}
