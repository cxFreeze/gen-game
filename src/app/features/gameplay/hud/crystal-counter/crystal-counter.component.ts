import { Component, inject, input } from '@angular/core';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { IconComponent } from '../../../../shared/icon/icon.component';

@Component({
    selector: 'gg-crystal-counter',
    imports: [IconComponent],
    host: {
        'role': 'img',
        '[attr.aria-label]': 'i18n.t("hud.crystals") + " " + count()',
    },
    template: '<gg-icon name="crystal" /><span>{{ count() }}</span>',
    styleUrl: './crystal-counter.component.scss',
})
export class CrystalCounterComponent {
    protected readonly i18n = inject(TranslationService);
    readonly count = input.required<number>();
}
