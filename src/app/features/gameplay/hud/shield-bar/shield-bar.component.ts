import { Component, computed, inject, input } from '@angular/core';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { shieldPerIcon } from '../../health-display';

/** Shield points, as blue icons that continue the row of hearts. */
@Component({
    selector: 'gg-shield-bar',
    host: {
        'role': 'img',
        '[attr.aria-label]': 'i18n.t("hud.shield") + " " + points()',
    },
    template: `
        @for (icon of icons(); track icon.index) {
            <svg viewBox="0 0 20 20" focusable="false" aria-hidden="true">
                <path class="fill" [attr.d]="icon.isFull ? 'M3 3H17V11H16V13H14V15H12V17H8V15H6V13H4V11H3Z' : 'M3 3H10V17H8V15H6V13H4V11H3Z'" />
                <path class="outline" d="M3 3H17V11H16V13H14V15H12V17H8V15H6V13H4V11H3Z" />
                <path class="highlight" d="M5 5H8V7H6V10H5Z" />
            </svg>
        }
    `,
    styleUrl: './shield-bar.component.scss',
})
export class ShieldBarComponent {
    protected readonly i18n = inject(TranslationService);
    readonly points = input.required<number>();
    protected readonly icons = computed(() => {
        const points = this.points();
        return Array.from({ length: Math.ceil(points / shieldPerIcon) }, (_, index) => ({
            index,
            isFull: points >= (index + 1) * shieldPerIcon,
        }));
    });
}
