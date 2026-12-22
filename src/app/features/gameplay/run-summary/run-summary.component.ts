import type { OutputEmitterRef } from '@angular/core';
import { Component, computed, inject, output } from '@angular/core';
import { GameRuntimeService } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../shared/button/button.directive';
import { DialogContext } from '../../../shared/services/dialog-context';
import { ItemBarComponent } from '../hud/item-bar/item-bar.component';

/** Minutes and seconds: `7:05`. */
function formatDuration(milliseconds: number) {
    const seconds = Math.floor(milliseconds / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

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
    private readonly runState = inject(GameRuntimeService).runState;
    protected readonly isVictory = computed(() => this.runState().status === 'victory');
    protected readonly summary = computed(() => this.runState().summary);
    protected readonly duration = computed(() => formatDuration(this.summary()?.duration ?? 0));
    readonly backToVillage = output<void>();
    readonly mainMenu = output<void>();

    protected leave(action: OutputEmitterRef<void>) {
        action.emit();
        this.dialog.close();
    }
}
