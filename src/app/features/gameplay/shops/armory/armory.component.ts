import { Component, computed, inject } from '@angular/core';
import { GameRuntimeService } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../../shared/button/button.directive';
import { IconComponent } from '../../../../shared/icon/icon.component';
import { CrystalCounterComponent } from '../../hud/crystal-counter/crystal-counter.component';
import { rarityColors } from '../../item-display';

/** The offer of the armorer: one item to buy. The game closes the shop after the purchase. */
@Component({
    selector: 'gg-armory',
    imports: [ButtonDirective, IconComponent, CrystalCounterComponent],
    templateUrl: './armory.component.html',
    styleUrl: './armory.component.scss',
})
export class ArmoryComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly gameRuntime = inject(GameRuntimeService);
    protected readonly rarityColors = rarityColors;
    protected readonly crystals = computed(() => this.gameRuntime.hud().crystals);
    protected readonly offer = computed(() => {
        const interaction = this.gameRuntime.interaction();
        return interaction?.kind === 'shop' && interaction.service === 'armory' ? interaction : null;
    });

    protected purchase(index: number) {
        this.gameRuntime.send({ type: 'purchaseArmoryItem', index });
    }

    protected close() {
        this.gameRuntime.send({ type: 'endInteraction' });
    }
}
