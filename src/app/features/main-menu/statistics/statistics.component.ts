import { Component, computed, inject } from '@angular/core';
import { TranslationService } from '../../../core/i18n/translation.service';
import type { TranslationKey } from '../../../core/i18n/translations/en';
import { SaveService } from '../../../core/save/save.service';
import { ButtonDirective } from '../../../shared/button/button.directive';
import { formatDuration } from '../../../shared/format-duration';
import { DialogContext } from '../../../shared/services/dialog-context';

interface Statistic {
    readonly label: TranslationKey;
    readonly value: string;
}

/** What the saved progression counts, one value per line. Opened with `DialogService`, over the main menu. */
@Component({
    selector: 'gg-statistics',
    imports: [ButtonDirective],
    template: `
        <h1>{{ i18n.t('menu.statistics') }}</h1>
        <dl>
            @for (statistic of statistics(); track statistic.label) {
                <div>
                    <dt>{{ i18n.t(statistic.label) }}</dt>
                    <dd>{{ statistic.value }}</dd>
                </div>
            }
        </dl>
        <button gg-button type="button" size="lg" variant="secondary" autofocus (click)="dialog.close()">{{ i18n.t('shop.close') }}</button>
    `,
    styleUrl: './statistics.component.scss',
})
export class StatisticsComponent {
    protected readonly i18n = inject(TranslationService);
    protected readonly dialog = inject(DialogContext);
    private readonly save = inject(SaveService);
    protected readonly statistics = computed((): Statistic[] => {
        const { day, crystals, victories, bestVictoryTimeMs, totalEnemiesDefeated } = this.save.profile();
        const count = (value: number) => value.toLocaleString(this.i18n.language());
        return [
            { label: 'statistics.day', value: count(day) },
            { label: 'hud.crystals', value: count(crystals) },
            { label: 'run.enemiesDefeated', value: count(totalEnemiesDefeated) },
            { label: 'statistics.victories', value: count(victories) },
            // No time without a victory.
            { label: 'run.bestTime', value: bestVictoryTimeMs === null ? '—' : formatDuration(bestVictoryTimeMs) },
        ];
    });
}
