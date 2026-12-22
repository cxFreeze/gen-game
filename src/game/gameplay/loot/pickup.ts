import type { Point2D } from '../../math/geometry';
import { lootConfig } from './loot-config';
import type { PickupBody, PickupKind } from './loot.interface';

export function isCrystal(kind: PickupKind): kind is keyof typeof lootConfig.crystalValues {
    return Object.hasOwn(lootConfig.crystalValues, kind);
}

/** A pickup thrown from its origin to its place on the ground, where it waits for the player. */
export class Pickup {
    private position: Point2D;
    private age = 0;
    /** Null until the pickup flies to the player. */
    private flightSpeed: number | null = null;

    constructor(
        readonly kind: PickupKind,
        /** It disappears with this chunk. */
        readonly chunk: string,
        private readonly origin: Point2D,
        private readonly landing: Point2D,
        private readonly body: PickupBody,
        /** Its value is already given: it only flies to the player, from any distance. */
        readonly isCredited = false,
    ) {
        this.position = origin;
    }

    get x() {
        return this.position.x;
    }

    get y() {
        return this.position.y;
    }

    /** Moves the pickup, toward the player when it is attracted. Returns true when the player is close enough to collect it. */
    update(player: Point2D | null, deltaTime: number): boolean {
        this.age += deltaTime;
        const { toss, magnet, collectDistance } = lootConfig;
        const progress = Math.min(1, this.age / toss.duration);
        if (progress < 1) {
            this.position = {
                x: this.origin.x + (this.landing.x - this.origin.x) * progress,
                y: this.origin.y + (this.landing.y - this.origin.y) * progress,
            };
        }
        else if (this.age - deltaTime < toss.duration) {
            this.position = this.landing;
        }

        let isInReach = false;
        if (player && progress >= 1) {
            const distance = Math.hypot(player.x - this.x, player.y - this.y);
            isInReach = distance <= collectDistance;
            if (this.flightSpeed === null && isCrystal(this.kind) && (this.isCredited || distance <= magnet.distance)) {
                this.flightSpeed = magnet.startSpeed;
            }
            if (this.flightSpeed !== null && !isInReach) {
                this.flightSpeed += magnet.acceleration * deltaTime / 1000;
                const step = Math.min(1, this.flightSpeed * deltaTime / 1000 / distance);
                this.position = { x: this.x + (player.x - this.x) * step, y: this.y + (player.y - this.y) * step };
                isInReach = distance * (1 - step) <= collectDistance;
            }
        }
        this.body.present({ x: this.x, y: toss.height * 4 * progress * (1 - progress), z: this.y });
        return isInReach;
    }

    showCollection() {
        this.body.showCollection();
    }

    dispose() {
        this.body.dispose();
    }
}
