import { Component, computed, inject } from '@angular/core';
import { GameRuntimeService } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../../shared/button/button.directive';
import { IconComponent } from '../../../../shared/icon/icon.component';
import { KeywordTextComponent } from '../../../../shared/keyword-text/keyword-text.component';

/** The offer of the armorer: one free item to take. The game closes the armory once it is chosen. */
@Component({
    selector: 'gg-armory',
    imports: [ButtonDirective, IconComponent, KeywordTextComponent],
    templateUrl: './armory.component.html',
    styleUrl: './armory.component.scss',
})
export class ArmoryComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly gameRuntime = inject(GameRuntimeService);
    protected readonly offer = computed(() => {
        const interaction = this.gameRuntime.interaction();
        return interaction?.kind === 'shop' && interaction.service === 'armory' ? interaction : null;
    });

    protected choose(index: number) {
        this.gameRuntime.send({ type: 'chooseArmoryItem', index });
    }

    protected close() {
        this.gameRuntime.send({ type: 'endInteraction' });
    }
}
