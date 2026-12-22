import { Component, computed, effect, inject, output, untracked } from '@angular/core';
import { GameRuntimeService } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { DialogService } from '../../../shared/services/dialog.service';
import { DebugPanelComponent } from '../../debug/debug-panel/debug-panel.component';
import { DamageVignetteComponent } from '../damage-vignette/damage-vignette.component';
import { DialogueBoxComponent } from '../dialogue/dialogue-box/dialogue-box.component';
import { HealthBarComponent } from '../health-bar/health-bar.component';
import { AnnouncementComponent } from '../hud/announcement/announcement.component';
import { BossBarComponent } from '../hud/boss-bar/boss-bar.component';
import { ControlsHintComponent } from '../hud/controls-hint/controls-hint.component';
import { CrystalCounterComponent } from '../hud/crystal-counter/crystal-counter.component';
import { InteractionPromptComponent } from '../hud/interaction-prompt/interaction-prompt.component';
import { ItemBarComponent } from '../hud/item-bar/item-bar.component';
import { RollGaugeComponent } from '../hud/roll-gauge/roll-gauge.component';
import { ShieldBarComponent } from '../hud/shield-bar/shield-bar.component';
import { GameMenuComponent } from '../game-menu/game-menu.component';
import { ItemPanelComponent } from '../item-panel/item-panel.component';
import { RunSummaryComponent } from '../run-summary/run-summary.component';
import { ArmoryComponent } from '../shops/armory/armory.component';
import { UpgradeShopComponent } from '../shops/upgrade-shop/upgrade-shop.component';
import { WorldLabelsComponent } from '../world-labels/world-labels.component';
import { GameSessionService } from '../game-session.service';

@Component({
    selector: 'gg-game-overlay',
    templateUrl: './game-overlay.component.html',
    styleUrl: './game-overlay.component.scss',
    imports: [
        DebugPanelComponent, HealthBarComponent, ShieldBarComponent, RollGaugeComponent, DamageVignetteComponent,
        CrystalCounterComponent, ItemBarComponent, InteractionPromptComponent, AnnouncementComponent, BossBarComponent,
        DialogueBoxComponent, WorldLabelsComponent, ControlsHintComponent,
    ],
    host: {
        '(window:keydown.escape)': 'onEscape($event)',
    },
})
export class GameOverlayComponent {
    private readonly runtime = inject(GameRuntimeService);
    private readonly i18n = inject(TranslationService);
    private readonly dialogs = inject(DialogService);
    protected readonly session = inject(GameSessionService);
    protected readonly hud = this.runtime.hud;
    protected readonly dialogue = computed(() => {
        const interaction = this.runtime.interaction();
        return this.runtime.mode() === 'dialogue' && interaction?.kind === 'dialogue' ? interaction : null;
    });
    readonly replay = output<void>();
    readonly mainMenu = output<void>();

    constructor() {
        effect(onCleanup => {
            const uiMode = this.runtime.mode();
            if (uiMode === 'item') {
                untracked(() => {
                    const dialog = this.dialogs.open(ItemPanelComponent, 'middle', {
                        ariaLabel: () => this.i18n.t('itemPanel.label'),
                        closeOnEscape: false,
                    });
                    onCleanup(() => dialog.close());
                });
                return;
            }
            if (uiMode === 'shop') {
                untracked(() => onCleanup(this.openShop()));
                return;
            }
            if (uiMode === 'paused') {
                untracked(() => onCleanup(this.openPauseMenu()));
            }
            else if (uiMode === 'run-over') {
                untracked(() => onCleanup(this.openRunSummary()));
            }
        });
    }

    /** Returns what closes it. */
    private openPauseMenu() {
        const dialog = this.dialogs.open(GameMenuComponent, 'middle', {
            ariaLabel: () => this.i18n.t('pause.title'),
            closeOnEscape: false,
        });
        dialog.outputs.resume.subscribe(() => this.session.resume());
        dialog.outputs.abandon.subscribe(() => {
            this.session.abandonRun();
            this.replay.emit();
        });
        dialog.outputs.mainMenu.subscribe(() => {
            this.session.abandonRun();
            this.mainMenu.emit();
        });
        return () => dialog.close();
    }

    /** Returns what closes it. */
    private openRunSummary() {
        const isVictory = this.runtime.runState().status === 'victory';
        const dialog = this.dialogs.open(RunSummaryComponent, 'middle', {
            ariaLabel: () => this.i18n.t(isVictory ? 'run.victory.title' : 'run.dead.title'),
            closeOnEscape: false,
        });
        dialog.outputs.backToVillage.subscribe(() => this.replay.emit());
        dialog.outputs.mainMenu.subscribe(() => this.mainMenu.emit());
        return () => dialog.close();
    }

    /** Returns what closes it. */
    private openShop() {
        const interaction = this.runtime.interaction();
        const isArmory = interaction?.kind === 'shop' && interaction.service === 'armory';
        const options = {
            ariaLabel: () => this.i18n.t(isArmory ? 'shop.armory.title' : 'shop.upgrades.title'),
            closeOnEscape: false,
        };
        const dialog = isArmory
            ? this.dialogs.open(ArmoryComponent, 'middle', options)
            : this.dialogs.open(UpgradeShopComponent, 'middle', options);
        return () => dialog.close();
    }

    protected onEscape(event: Event) {
        if (!(event instanceof KeyboardEvent) || event.defaultPrevented) {
            return;
        }
        event.preventDefault();
        if (event.repeat) {
            return;
        }
        const mode = this.runtime.mode();
        if (mode === 'dialogue' || mode === 'shop') {
            this.runtime.send({ type: 'endInteraction' });
        }
        else {
            this.session.togglePause();
        }
    }
}
