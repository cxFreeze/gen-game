import { Component, computed, inject, input } from '@angular/core';
import { TranslationService } from '../../core/i18n/translation.service';
import type { TranslationKey } from '../../core/i18n/translations/en';
import { TooltipDirective } from '../tooltip/tooltip.directive';

/** A translated text whose marked keywords are underlined and explained by a tooltip. */
@Component({
    selector: 'gg-keyword-text',
    imports: [TooltipDirective],
    template: `
        @for (part of parts(); track $index) {
            @if (part.explanation; as explanation) {
                <span class="keyword" [ggTooltip]="i18n.t(explanation)">{{ part.text }}</span>
            }
            @else {
                <span>{{ part.text }}</span>
            }
        }
    `,
    styleUrl: './keyword-text.component.scss',
})
export class KeywordTextComponent {
    protected readonly i18n = inject(TranslationService);
    readonly key = input.required<TranslationKey>();
    protected readonly parts = computed(() => this.i18n.getParts(this.key()));
}
