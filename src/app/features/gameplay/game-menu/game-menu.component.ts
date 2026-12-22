import type { OutputEmitterRef } from '@angular/core';
import { Component, inject, input, output } from '@angular/core';
import { TranslationService } from '../../../core/i18n/translation.service';
import { ButtonDirective } from '../../../shared/button/button.directive';
import { LanguageSelectorComponent } from '../../../shared/language-selector/language-selector.component';
import { DialogContext } from '../../../shared/services/dialog-context';

@Component({
    selector: 'gg-game-menu',
    imports: [ButtonDirective, LanguageSelectorComponent],
    template: `
        <h1>{{ i18n.t(mode() === 'pause' ? 'pause.title' : 'run.gameOver') }}</h1>
        <div class="actions">
            @if (mode() === 'pause') {
                <button gg-button type="button" size="lg" autofocus (click)="closeMenu(resume)">{{ i18n.t('menu.resume') }}</button>
            }
            <button gg-button type="button" size="lg" [variant]="mode() === 'pause' ? 'secondary' : 'primary'" [autofocus]="mode() === 'game-over'" (click)="closeMenu(replay)">{{ i18n.t('menu.replay') }}</button>
            <button gg-button type="button" size="lg" variant="secondary" (click)="closeMenu(mainMenu)">{{ i18n.t('menu.mainMenu') }}</button>
        </div>
        @if (mode() === 'pause') {
            <gg-language-selector />
        }
    `,
    styleUrl: './game-menu.component.scss',
})
export class GameMenuComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly dialog = inject(DialogContext);
    readonly mode = input<'game-over' | 'pause'>('game-over');
    readonly resume = output<void>();
    readonly replay = output<void>();
    readonly mainMenu = output<void>();

    protected closeMenu(action: OutputEmitterRef<void>) {
        action.emit();
        this.dialog.close();
    }
}
