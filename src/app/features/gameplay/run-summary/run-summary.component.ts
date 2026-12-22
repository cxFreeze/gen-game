import type { OutputEmitterRef } from '@angular/core';
import { Component, computed, inject, output } from '@angular/core';
import { GameRuntimeService } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../shared/button/button.directive';
import { formatDuration } from '../../../shared/format-duration';
import { DialogContext } from '../../../shared/services/dialog-context';
import { ItemBarComponent } from '../hud/item-bar/item-bar.component';

/** The end of the day, after a death or a victory. */
@Component({
    selector: 'gg-run-summary',
    imports: [ButtonDirective, ItemBarComponent],
    templateUrl: './run-summary.component.html',
    styleUrl: './run-summary.component.scss',
})
export class RunSummaryComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly dialog = inject(DialogContext);
    private readonly gameRuntime = inject(GameRuntimeService);
    private readonly runState = this.gameRuntime.runState;
    protected readonly isVictory = computed(() => this.runState().status === 'victory');
    protected readonly summary = computed(() => this.runState().summary);
    protected readonly duration = computed(() => formatDuration(this.summary()?.duration ?? 0));
    /** After a victory only. */
    protected readonly bestTime = computed(() => {
        const time = this.gameRuntime.profile()?.bestVictoryTimeMs ?? null;
        return this.isVictory() && time !== null ? formatDuration(time) : null;
    });
    readonly backToVillage = output<void>();
    readonly mainMenu = output<void>();

    protected leave(action: OutputEmitterRef<void>) {
        action.emit();
        this.dialog.close();
    }
}
