import { Component, computed, inject, input } from '@angular/core';
import { TranslationService } from '../../../core/i18n/translation.service';
import { HeartComponent } from '../../../shared/heart/heart.component';
import { healthPerHeart } from '../health-display';

@Component({
    selector: 'gg-health-bar',
    imports: [HeartComponent],
    host: {
        'role': 'meter',
        '[attr.aria-label]': 'i18n.t("hud.health")',
        'aria-valuemin': '0',
        '[attr.aria-valuemax]': 'max()',
        '[attr.aria-valuenow]': 'current()',
    },
    template: `
        @for (heart of hearts(); track heart.index) {
            <gg-heart [fill]="heart.fill" />
        }
    `,
    styleUrl: './health-bar.component.scss',
})
export class HealthBarComponent {
    protected readonly i18n = inject(TranslationService);
    readonly current = input.required<number>();
    readonly max = input.required<number>();
    protected readonly hearts = computed(() => {
        const currentHealth = this.current();
        return Array.from({ length: Math.ceil(this.max() / healthPerHeart) }, (_, index) => {
            const remainingHealth = currentHealth - index * healthPerHeart;
            const fill: 0 | 0.5 | 1 = remainingHealth >= healthPerHeart ? 1 : remainingHealth > 0 ? 0.5 : 0;
            return { index, fill };
        });
    });
}
