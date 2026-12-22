import { Component, inject } from '@angular/core';
import { TranslationService } from '../../core/i18n/translation.service';
import { ButtonDirective } from '../button/button.directive';

@Component({
    selector: 'gg-language-selector',
    imports: [ButtonDirective],
    host: {
        'role': 'group',
        '[attr.aria-label]': 'i18n.t("language.label")',
    },
    template: `
        @for (language of i18n.languages; track language.code) {
            <button
                gg-button
                type="button"
                size="sm"
                [variant]="language.code === i18n.language() ? 'primary' : 'secondary'"
                [attr.aria-pressed]="language.code === i18n.language()"
                [attr.lang]="language.code"
                (click)="i18n.setLanguage(language.code)">{{ language.name }}</button>
        }
    `,
    styleUrl: './language-selector.component.scss',
})
export class LanguageSelectorComponent {
    protected readonly i18n = inject(TranslationService);
}
