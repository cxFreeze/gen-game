import { Component, computed, inject, input } from '@angular/core';
import { TranslationService } from '../../../../core/i18n/translation.service';

/** Fills while the roll recharges. */
@Component({
    selector: 'gg-roll-gauge',
    host: {
        'role': 'meter',
        '[attr.aria-label]': 'i18n.t("hud.roll")',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        '[attr.aria-valuenow]': 'percentage()',
        '[class.is-ready]': 'charge() >= 1',
    },
    template: '<div class="fill" [style.width.%]="percentage()"></div>',
    styleUrl: './roll-gauge.component.scss',
})
export class RollGaugeComponent {
    protected readonly i18n = inject(TranslationService);
    /** From 0 to 1, when the roll is ready. */
    readonly charge = input.required<number>();
    protected readonly percentage = computed(() => Math.round(this.charge() * 100));
}
