import type { WorldAnchor } from '../../core/game-runtime/game-runtime.service';
import type { TranslationKey } from '../../core/i18n/translations/en';

export type NpcId = WorldAnchor['npc'];

export const npcRoles: Readonly<Record<NpcId, TranslationKey>> = {
    barnaby: 'npc.barnaby.role',
    ozric: 'npc.ozric.role',
    berta: 'npc.berta.role',
    fred: 'npc.fred.role',
    pip: 'npc.villager.role',
    rusty: 'npc.villager.role',
};
