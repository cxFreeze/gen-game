import { Component, inject } from '@angular/core';
import { TranslationService } from '../../../core/i18n/translation.service';

/** The keys of the game: one label per action. */
@Component({
    selector: 'gg-controls-list',
    template: `
        <ul [attr.aria-label]="i18n.t('controls.title')">
            @for (action of actions; track action) {
                <li>{{ i18n.t(\`controls.\${action}\`) }}</li>
            }
        </ul>
    `,
    styleUrl: './controls-list.component.scss',
})
export class ControlsListComponent {
    protected readonly i18n = inject(TranslationService);
    protected readonly actions = ['move', 'aim', 'fire', 'roll', 'interact', 'pause'] as const;
}
