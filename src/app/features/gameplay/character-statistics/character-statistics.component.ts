import { Component, computed, inject } from '@angular/core';
import { GameRuntimeService } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import type { TranslationKey } from '../../../core/i18n/translations/en';
import { KeywordTextComponent } from '../../../shared/keyword-text/keyword-text.component';
import { healthPerHeart } from '../health-display';

interface Statistic {
    readonly label: TranslationKey;
    readonly value: string;
}

/** The final statistics of the character, upgrades and items included, one per line. */
@Component({
    selector: 'gg-character-statistics',
    imports: [KeywordTextComponent],
    template: `
        <dl>
            @for (statistic of statistics(); track statistic.label) {
                <div>
                    <dt><gg-keyword-text [key]="statistic.label" /></dt>
                    <dd>{{ statistic.value }}</dd>
                </div>
            }
        </dl>
    `,
    styleUrl: './character-statistics.component.scss',
})
export class CharacterStatisticsComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly hud = inject(GameRuntimeService).hud;
    protected readonly statistics = computed((): Statistic[] => {
        const { maxHealth, stats } = this.hud();
        const format = (value: number, options: Intl.NumberFormatOptions = { maximumFractionDigits: 1 }) =>
            value.toLocaleString(this.i18n.language(), options);
        const statistics: Statistic[] = [
            { label: 'stats.maxHealth', value: this.i18n.t('stats.hearts', { count: format(maxHealth / healthPerHeart) }) },
            { label: 'stats.damage', value: format(stats.damage) },
            { label: 'stats.fireRate', value: this.i18n.t('stats.perSecond', { count: format(stats.fireRate, { maximumFractionDigits: 2 }) }) },
            { label: 'stats.speed', value: format(stats.speed) },
            { label: 'stats.range', value: format(stats.range) },
            { label: 'stats.criticalChance', value: format(stats.criticalChance, { style: 'percent' }) },
        ];
        if (stats.shieldCapacity > 0) {
            statistics.push({ label: 'hud.shield', value: format(stats.shieldCapacity) });
        }
        return statistics;
    });
}
