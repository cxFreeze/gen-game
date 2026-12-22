import { Component, inject, input } from '@angular/core';
import type { HudSnapshot } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { PanelComponent } from '../../../../shared/panel/panel.component';

/** What the interaction key does here. */
@Component({
    selector: 'gg-interaction-prompt',
    imports: [PanelComponent],
    host: { 'role': 'status' },
    template: `
        @if (prompt(); as action) {
            <gg-panel>{{ i18n.t(\`hud.prompt.\${action}\`) }}</gg-panel>
        }
    `,
    styleUrl: './interaction-prompt.component.scss',
})
export class InteractionPromptComponent {
    protected readonly i18n = inject(TranslationService);
    readonly prompt = input.required<HudSnapshot['prompt']>();
}
