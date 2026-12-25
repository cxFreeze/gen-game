import type { Point2D } from '../../math/geometry';
import { directionFromAngle } from '../world/compass';
import { worldConfig } from '../world/world-config';
import type { NpcId, NpcService } from './npc.interface';

export interface NpcDefinition extends Point2D {
    readonly id: NpcId;
    /** World direction the NPC looks in when nobody is close. */
    readonly direction: number;
    readonly service: NpcService | null;
}

export const npcConfig = {
    /** Radius of the solid part of an NPC, the same for all: staffs and tails do not block the way. */
    radius: 7,
    /** Within this distance, the NPC turns to the player and can be talked to. */
    interactionDistance: 35,
    /** Radians per second. */
    turnSpeed: 4,
    /** Milliseconds between the end of the loading and the introduction. */
    introDelay: 1500,
};

/** A post around the hub plaza, in degrees clockwise on screen from north. The NPC faces the plaza, or turns its back to it. */
function createNpc(id: NpcId, angle: number, radius: number, options: { service?: NpcService, isFacingOut?: boolean } = {}): NpcDefinition {
    const { x, y } = directionFromAngle(angle);
    const side = options.isFacingOut ? 1 : -1;
    return {
        id,
        x: worldConfig.hub.x + x * radius,
        y: worldConfig.hub.y + y * radius,
        direction: Math.atan2(side * x, side * y),
        service: options.service ?? null,
    };
}

export const npcDefinitions: readonly NpcDefinition[] = [
    // The mayor waits for the player, who starts further south.
    createNpc('barnaby', 180, 45, { isFacingOut: true }),
    createNpc('ozric', -65, 95, { service: 'upgrades' }),
    createNpc('berta', 60, 105, { service: 'armory' }),
    // Alone to the left of his tower, far enough north of the narrow house that it does not hide him from the south.
    createNpc('fred', -61, 204),
    createNpc('pip', 24, 108),
    createNpc('rusty', 160, 120),
];
