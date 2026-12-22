import type { OutputEmitterRef } from '@angular/core';
import { Component, DestroyRef, inject, output } from '@angular/core';
import { GameRuntimeService } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../shared/button/button.directive';
import { ConfirmationComponent } from '../../../shared/confirmation/confirmation.component';
import { IconComponent } from '../../../shared/icon/icon.component';
import { LanguageSelectorComponent } from '../../../shared/language-selector/language-selector.component';
import { DialogContext } from '../../../shared/services/dialog-context';
import { DialogService } from '../../../shared/services/dialog.service';
import { ControlsListComponent } from '../controls-list/controls-list.component';
import { rarityColors } from '../item-display';

/** The pause menu. */
@Component({
    selector: 'gg-game-menu',
    imports: [ButtonDirective, ControlsListComponent, IconComponent, LanguageSelectorComponent],
    templateUrl: './game-menu.component.html',
    styleUrl: './game-menu.component.scss',
})
export class GameMenuComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly dialog = inject(DialogContext);
    private readonly dialogs = inject(DialogService);
    private readonly destroyRef = inject(DestroyRef);
    protected readonly hud = inject(GameRuntimeService).hud;
    protected readonly rarityColors = rarityColors;
    readonly resume = output<void>();
    /** Both leave the run, once confirmed. */
    readonly abandon = output<void>();
    readonly mainMenu = output<void>();

    protected closeMenu(action: OutputEmitterRef<void>) {
        action.emit();
        this.dialog.close();
    }

    /** Leaving the run costs its items and a day. */
    protected confirmLeaving(action: OutputEmitterRef<void>) {
        const confirmation = this.dialogs.open(ConfirmationComponent, 'middle', {
            inputs: {
                heading: 'menu.abandon',
                consequence: 'menu.abandonConsequence',
                action: action === this.mainMenu ? 'menu.mainMenu' : 'menu.abandon',
            },
            ariaLabel: () => this.i18n.t('menu.abandon'),
        });
        const stopListening = this.destroyRef.onDestroy(() => confirmation.close());
        confirmation.outputs.confirmed.subscribe(() => {
            stopListening();
            this.closeMenu(action);
        });
    }
}
