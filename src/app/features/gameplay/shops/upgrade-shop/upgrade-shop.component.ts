import { Component, computed, inject } from '@angular/core';
import { GameRuntimeService, type UpgradeShopInteraction } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../../shared/button/button.directive';
import { HoldRepeatDirective } from '../../../../shared/button/hold-repeat.directive';
import { IconComponent } from '../../../../shared/icon/icon.component';
import { CrystalCounterComponent } from '../../hud/crystal-counter/crystal-counter.component';

type Upgrade = UpgradeShopInteraction['upgrades'][number];

/** The lasting upgrades of the wizard. The game computes the effects and the costs, and decides of the purchases. */
@Component({
    selector: 'gg-upgrade-shop',
    imports: [ButtonDirective, HoldRepeatDirective, IconComponent, CrystalCounterComponent],
    templateUrl: './upgrade-shop.component.html',
    styleUrl: './upgrade-shop.component.scss',
})
export class UpgradeShopComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly gameRuntime = inject(GameRuntimeService);
    protected readonly crystals = computed(() => this.gameRuntime.hud().crystals);
    protected readonly upgrades = computed(() => {
        const interaction = this.gameRuntime.interaction();
        return interaction?.kind === 'shop' && interaction.service === 'upgrades' ? interaction.upgrades : [];
    });

    protected getEffectText(id: Upgrade['id'], effect: Upgrade['effect']) {
        const language = this.i18n.language();
        const values = Object.entries(effect).map(([name, value]) => [name, value.toLocaleString(language)]);
        return this.i18n.t(`upgrade.${id}.effect`, Object.fromEntries(values));
    }

    protected getDots({ done, total }: { readonly done: number, readonly total: number }) {
        return Array.from({ length: total }, (_, index) => index < done);
    }

    /** Says the price, and that it is out of reach when it is. */
    protected getPurchaseLabel({ id, cost }: Upgrade) {
        if (cost === null) {
            return null;
        }
        const label = this.i18n.t('shop.buyLabel', { item: this.i18n.t(`upgrade.${id}.name`), cost });
        return cost > this.crystals() ? `${label} — ${this.i18n.t('shop.notEnough')}` : label;
    }

    protected purchase(id: Upgrade['id']) {
        this.gameRuntime.send({ type: 'purchaseUpgrade', id });
    }

    protected close() {
        this.gameRuntime.send({ type: 'endInteraction' });
    }
}
