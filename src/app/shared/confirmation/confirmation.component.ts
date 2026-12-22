import { Component, inject, input, output } from '@angular/core';
import { TranslationService } from '../../core/i18n/translation.service';
import type { TranslationKey } from '../../core/i18n/translations/en';
import { ButtonDirective } from '../button/button.directive';
import { DialogContext } from '../services/dialog-context';

/** Asks before an action that cannot be undone. Opened with `DialogService`, over the menu that asks. */
@Component({
    selector: 'gg-confirmation',
    imports: [ButtonDirective],
    template: `
        <h1>{{ i18n.t(heading()) }}</h1>
        <p>{{ i18n.t(consequence()) }}</p>
        <div class="actions">
            <button gg-button type="button" size="lg" variant="secondary" autofocus (click)="dialog.close()">{{ i18n.t('menu.cancel') }}</button>
            <button gg-button type="button" size="lg" (click)="confirm()">{{ i18n.t(action()) }}</button>
        </div>
    `,
    styleUrl: './confirmation.component.scss',
})
export class ConfirmationComponent {
    protected readonly i18n = inject(TranslationService);
    protected readonly dialog = inject(DialogContext);
    readonly heading = input.required<TranslationKey>();
    readonly consequence = input.required<TranslationKey>();
    /** Label of the button that confirms. */
    readonly action = input.required<TranslationKey>();
    readonly confirmed = output<void>();

    protected confirm() {
        this.confirmed.emit();
        this.dialog.close();
    }
}
