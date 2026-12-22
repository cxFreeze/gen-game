import type { HudItem } from '../../core/game-runtime/game-runtime.service';

export const rarityColors: Readonly<Record<HudItem['rarity'], string>> = {
    common: 'var(--rarity-common)',
    rare: 'var(--rarity-rare)',
    epic: 'var(--rarity-epic)',
};
