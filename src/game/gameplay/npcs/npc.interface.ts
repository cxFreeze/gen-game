export type NpcId = 'barnaby' | 'ozric' | 'berta' | 'fred' | 'pip' | 'rusty';

/** What an NPC opens after its lines: the upgrades of the wizard or the offer of the armorer. */
export type NpcService = 'upgrades' | 'armory';

/** Physical presence of an NPC, implemented by the rendering adapter. */
export interface NpcBody {
    /** World angle in radians, like the rotation of the characters. */
    rotation: number;
    dispose(): void;
}
