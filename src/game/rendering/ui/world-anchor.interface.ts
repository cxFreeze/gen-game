import type { NpcId } from '../../gameplay/npcs/npc.interface';

/** Where to show the label of an NPC, as fractions of the canvas from its top left corner. */
export interface WorldAnchor {
    readonly npc: NpcId;
    readonly x: number;
    readonly y: number;
}
