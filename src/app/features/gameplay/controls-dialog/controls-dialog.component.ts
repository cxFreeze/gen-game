import { Component, inject } from '@angular/core';
import { TranslationService } from '../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../shared/button/button.directive';
import { DialogContext } from '../../../shared/services/dialog-context';
import { ControlsListComponent } from '../controls-list/controls-list.component';

/** The keys of the game. Opened with `DialogService`, over the pause menu. */
@Component({
    selector: 'gg-controls-dialog',
    imports: [ButtonDirective, ControlsListComponent],
    template: `
        <h1>{{ i18n.t('controls.title') }}</h1>
        <gg-controls-list />
        <button gg-button type="button" size="lg" variant="secondary" autofocus (click)="dialog.close()">{{ i18n.t('shop.close') }}</button>
    `,
    styleUrl: './controls-dialog.component.scss',
})
export class ControlsDialogComponent {
    protected readonly i18n = inject(TranslationService);
    protected readonly dialog = inject(DialogContext);
}
