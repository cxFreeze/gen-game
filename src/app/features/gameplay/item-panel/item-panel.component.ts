import { Component, computed, inject } from '@angular/core';
import { GameRuntimeService } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../shared/button/button.directive';
import { IconComponent } from '../../../shared/icon/icon.component';
import { KeywordTextComponent } from '../../../shared/keyword-text/keyword-text.component';

/** The item found in a chest, or several to choose one from. The game closes the panel once an item is taken, or all are left. */
@Component({
    selector: 'gg-item-panel',
    imports: [ButtonDirective, IconComponent, KeywordTextComponent],
    templateUrl: './item-panel.component.html',
    styleUrl: './item-panel.component.scss',
})
export class ItemPanelComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly gameRuntime = inject(GameRuntimeService);
    protected readonly items = computed(() => {
        const interaction = this.gameRuntime.interaction();
        return interaction?.kind === 'item' ? interaction.items : [];
    });

    protected take(index: number) {
        this.gameRuntime.send({ type: 'takeItem', index });
    }

    /** What is left is lost. */
    protected leave() {
        this.gameRuntime.send({ type: 'declineItem' });
    }
}
