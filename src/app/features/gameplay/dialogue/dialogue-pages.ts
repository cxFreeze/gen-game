import type { DialogueInteraction } from '../../../core/game-runtime/game-runtime.service';
import type { TranslationKey } from '../../../core/i18n/translations/en';

const introPages: readonly TranslationKey[] = [
    'dialogue.barnaby.intro.1', 'dialogue.barnaby.intro.2', 'dialogue.barnaby.intro.3', 'dialogue.barnaby.intro.4',
    'dialogue.barnaby.intro.5', 'dialogue.barnaby.intro.6', 'dialogue.barnaby.intro.7',
];

/** The texts to read one after the other. */
export function getDialoguePages({ dialogue }: DialogueInteraction): readonly TranslationKey[] {
    return dialogue === 'barnaby.intro' ? introPages : [`dialogue.${dialogue}`];
}
