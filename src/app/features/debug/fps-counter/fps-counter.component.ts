import { Component, inject, input } from '@angular/core';
import { TranslationService } from '../../../core/i18n/translation.service';
import { PanelComponent } from '../../../shared/panel/panel.component';

@Component({
    selector: 'gg-fps-counter',
    imports: [PanelComponent],
    template: `<gg-panel>{{ i18n.t('debug.fps', { fps: fps() }) }}</gg-panel>`,
    styleUrl: './fps-counter.component.scss',
})
export class FpsCounterComponent {
    protected readonly i18n = inject(TranslationService);
    readonly fps = input.required<number>();
}
