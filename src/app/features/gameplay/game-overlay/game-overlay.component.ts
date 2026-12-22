import { Component, effect, inject, output, untracked } from '@angular/core';
import { GameRuntimeService } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { DialogService } from '../../../shared/services/dialog.service';
import { DebugPanelComponent } from '../../debug/debug-panel/debug-panel.component';
import { DamageVignetteComponent } from '../damage-vignette/damage-vignette.component';
import { HealthBarComponent } from '../health-bar/health-bar.component';
import { AnnouncementComponent } from '../hud/announcement/announcement.component';
import { CrystalCounterComponent } from '../hud/crystal-counter/crystal-counter.component';
import { InteractionPromptComponent } from '../hud/interaction-prompt/interaction-prompt.component';
import { ItemBarComponent } from '../hud/item-bar/item-bar.component';
import { RollGaugeComponent } from '../hud/roll-gauge/roll-gauge.component';
import { ShieldBarComponent } from '../hud/shield-bar/shield-bar.component';
import { GameMenuComponent } from '../game-menu/game-menu.component';
import { ItemPanelComponent } from '../item-panel/item-panel.component';
import { GameSessionService } from '../game-session.service';

@Component({
    selector: 'gg-game-overlay',
    templateUrl: './game-overlay.component.html',
    styleUrl: './game-overlay.component.scss',
    imports: [
        DebugPanelComponent, HealthBarComponent, ShieldBarComponent, RollGaugeComponent, DamageVignetteComponent,
        CrystalCounterComponent, ItemBarComponent, InteractionPromptComponent, AnnouncementComponent,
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
            if (uiMode !== 'run-over' && uiMode !== 'paused') {
                return;
            }
            const mode = uiMode === 'paused' ? 'pause' : 'game-over';
            untracked(() => {
                const dialog = this.dialogs.open(GameMenuComponent, 'middle', {
                    inputs: { mode },
                    ariaLabel: () => this.i18n.t(mode === 'pause' ? 'pause.title' : 'run.gameOver'),
                    closeOnEscape: false,
                });
                dialog.outputs.resume.subscribe(() => this.session.resume());
                dialog.outputs.replay.subscribe(() => this.replay.emit());
                dialog.outputs.mainMenu.subscribe(() => this.mainMenu.emit());
                onCleanup(() => dialog.close());
            });
        });
    }

    protected onEscape(event: Event) {
        if (!(event instanceof KeyboardEvent) || event.defaultPrevented) {
            return;
        }
        event.preventDefault();
        if (!event.repeat) {
            this.session.togglePause();
        }
    }
}
