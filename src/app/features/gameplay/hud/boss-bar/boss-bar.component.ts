import { Component, computed, inject, input } from '@angular/core';
import { type HudSnapshot } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';

/** Name and health of the boss, with a notch where each phase starts. */
@Component({
    selector: 'gg-boss-bar',
    template: `
        <div class="name">{{ name() }}</div>
        <div class="bar" role="meter" aria-valuemin="0" aria-valuemax="100"
            [attr.aria-label]="i18n.t('hud.bossHealth', { name: name() })" [attr.aria-valuenow]="percentage()">
            <div class="fill" [style.width.%]="boss().healthRatio * 100"></div>
            @for (threshold of boss().phaseThresholds; track threshold) {
                <div class="notch" [style.left.%]="threshold * 100"></div>
            }
        </div>
    `,
    styleUrl: './boss-bar.component.scss',
})
export class BossBarComponent {
    protected readonly i18n = inject(TranslationService);
    readonly boss = input.required<NonNullable<HudSnapshot['boss']>>();
    protected readonly name = computed(() => this.i18n.t(`boss.${this.boss().id}.name`));
    /** At least 1 while the boss lives. */
    protected readonly percentage = computed(() => Math.ceil(this.boss().healthRatio * 100));
}
