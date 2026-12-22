import type { Point2D } from '../../math/geometry';
import type { RandomSource } from '../../math/random';
import type { GameView } from '../game-view.interface';
import type { DebugPickup } from '../ui/ui-snapshot.interface';
import type { PickupKind } from './loot.interface';
import { Pickup } from './pickup';

/** Pickups on the ground, until the player collects them or their chunk is unloaded. */
export class PickupSystem {
    private readonly pickups = new Set<Pickup>();
    private count = 0;

    constructor(
        private readonly view: Pick<GameView, 'createPickup'>,
        private readonly getChunk: (x: number, y: number) => string,
        /** Gives the pickup to the player, or returns false to leave it on the ground. */
        private readonly collect: (kind: PickupKind) => boolean,
        private readonly random: RandomSource,
    ) {}

    /** With `isCredited`, the player already has the value of the crystals: they only fly to it, from any distance. */
    add(kind: PickupKind, origin: Point2D, landing = origin, isCredited = false) {
        const body = this.view.createPickup(`pickup-${++this.count}`, kind, { x: origin.x, y: 0, z: origin.y });
        this.pickups.add(new Pickup(kind, this.getChunk(landing.x, landing.y), origin, landing, body, isCredited));
    }

    /** Throws pickups all around an origin. */
    scatter(kinds: readonly PickupKind[], { x, y }: Point2D, distances: { readonly min: number, readonly max: number }, isCredited = false) {
        const firstAngle = this.random() * 2 * Math.PI;
        kinds.forEach((kind, index) => {
            const angle = firstAngle + index * 2 * Math.PI / kinds.length;
            const distance = distances.min + this.random() * (distances.max - distances.min);
            this.add(kind, { x, y }, { x: x + Math.sin(angle) * distance, y: y + Math.cos(angle) * distance }, isCredited);
        });
    }

    /** Without a living player, the pickups stay where they are. */
    update(player: Point2D | null, deltaTime: number) {
        for (const pickup of this.pickups) {
            if (pickup.update(player, deltaTime) && (pickup.isCredited || this.collect(pickup.kind))) {
                pickup.showCollection();
                this.remove(pickup);
            }
        }
    }

    unloadChunk(chunk: string) {
        for (const pickup of this.pickups) {
            if (pickup.chunk === chunk) {
                this.remove(pickup);
            }
        }
    }

    getDebugPickups(): DebugPickup[] {
        return [...this.pickups].map(({ kind, x, y }) => ({ kind, x, y }));
    }

    private remove(pickup: Pickup) {
        this.pickups.delete(pickup);
        pickup.dispose();
    }

    dispose() {
        this.pickups.forEach(pickup => pickup.dispose());
        this.pickups.clear();
    }
}
