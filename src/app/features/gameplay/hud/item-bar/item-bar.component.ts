import { Component, inject, input } from '@angular/core';
import type { HudItem } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { IconComponent } from '../../../../shared/icon/icon.component';

/** The items of the run, in the order they were obtained. */
@Component({
    selector: 'gg-item-bar',
    imports: [IconComponent],
    host: {
        'role': 'list',
        '[attr.aria-label]': 'i18n.t("hud.items")',
    },
    template: `
        @for (item of items(); track item.id) {
            <div class="item" role="listitem" [attr.aria-label]="i18n.t(\`item.\${item.id}.name\`)">
                <gg-icon [name]="item.id" />
            </div>
        }
    `,
    styleUrl: './item-bar.component.scss',
})
export class ItemBarComponent {
    protected readonly i18n = inject(TranslationService);
    readonly items = input.required<readonly HudItem[]>();
}
