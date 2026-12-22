import { Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { TranslationService } from '../../../core/i18n/translation.service';
import { GameSessionService } from '../game-session.service';

@Component({
    selector: 'gg-game-viewport',
    template: `<canvas #renderCanvas id="render-canvas" [attr.aria-label]="i18n.t('viewport.label')"></canvas>`,
    styleUrl: './game-viewport.component.scss',
})
export class GameViewportComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly renderCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('renderCanvas');
    private readonly destroyRef = inject(DestroyRef);
    private readonly gameSession = inject(GameSessionService);

    constructor() {
        afterNextRender(() => this.gameSession.start(this.renderCanvas().nativeElement));
        this.destroyRef.onDestroy(() => this.gameSession.dispose());
    }
}
