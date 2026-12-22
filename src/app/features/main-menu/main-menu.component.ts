import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { GameRuntimeService } from '../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../core/i18n/translation.service';
import { SaveService } from '../../core/save/save.service';
import { ButtonDirective } from '../../shared/button/button.directive';
import { ConfirmationComponent } from '../../shared/confirmation/confirmation.component';
import { formatDuration } from '../../shared/format-duration';
import { IconComponent } from '../../shared/icon/icon.component';
import { LanguageSelectorComponent } from '../../shared/language-selector/language-selector.component';
import { DialogService } from '../../shared/services/dialog.service';

@Component({
    selector: 'gg-main-menu',
    imports: [ButtonDirective, IconComponent, LanguageSelectorComponent],
    host: {
        '[class.loading-screen]': 'mode() === "loading"',
    },
    template: `
        <main aria-labelledby="menu-title">
            <div class="preview" [attr.aria-busy]="isLoading()">
                <canvas #previewCanvas role="img" [attr.aria-label]="i18n.t(mode() === 'loading' ? 'menu.duckRunning' : 'menu.duckIdling')"></canvas>
            </div>
            <div class="menu-content">
                <h1 id="menu-title">{{ i18n.t('app.title') }}</h1>
                @if (mode() === 'loading') {
                    @if (error() !== null) {
                        <p class="status" role="alert">{{ i18n.t('loading.error') }}</p>
                        <p class="error-message">{{ i18n.t('loading.failed') }}</p>
                        @if (error(); as detail) {
                            <p class="error-message">{{ detail }}</p>
                        }
                    }
                    @else {
                        <p class="status" role="status">{{ i18n.t('loading.inProgress') }}</p>
                    }
                }
                @else {
                    @if (save.hasProgress()) {
                        <div class="progress">
                            <div>{{ i18n.t('run.day', { day: save.profile().day }) }}</div>
                            <div class="crystals" role="img" [attr.aria-label]="i18n.t('hud.crystals') + ' ' + save.profile().crystals">
                                <gg-icon name="crystal" />{{ save.profile().crystals }}
                            </div>
                            @if (save.profile().victories > 0) {
                                <div>{{ i18n.t('menu.bossDefeated', { count: save.profile().victories }) }}</div>
                            }
                            @if (bestTime(); as time) {
                                <div>{{ i18n.t('menu.bestTime', { time }) }}</div>
                            }
                        </div>
                    }
                    <button gg-button type="button" size="xl" (click)="play.emit()">{{ i18n.t('menu.play') }}</button>
                    <gg-language-selector />
                    <button gg-button type="button" size="sm" variant="secondary" [disabled]="!save.hasProgress()" (click)="confirmReset()">{{ i18n.t('menu.reset') }}</button>
                }
            </div>
        </main>
    `,
    styleUrl: './main-menu.component.scss',
})
export class MainMenuComponent {
    protected readonly i18n = inject(TranslationService);
    protected readonly save = inject(SaveService);
    private readonly dialogs = inject(DialogService);
    private readonly previewCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('previewCanvas');
    private readonly destroyRef = inject(DestroyRef);
    private readonly runtime = inject(GameRuntimeService);
    private canvas: HTMLCanvasElement | undefined;
    protected readonly isLoading = signal(true);
    /** Null without a victory. */
    protected readonly bestTime = computed(() => {
        const { bestVictoryTimeMs } = this.save.profile();
        return bestVictoryTimeMs === null ? null : formatDuration(bestVictoryTimeMs);
    });
    readonly mode = input<'menu' | 'loading'>('menu');
    /** Technical detail of a failed loading, possibly empty; null when nothing failed. */
    readonly error = input<string | null>(null);
    readonly play = output<void>();

    constructor() {
        afterNextRender(() => this.loadPreview());
        effect(() => {
            const animation = this.mode() === 'loading' ? 'Running' : 'Idle';
            if (this.canvas) {
                this.runtime.setMenuPreviewAnimation(this.canvas, animation);
            }
        });
        this.destroyRef.onDestroy(() => {
            if (this.canvas) {
                this.runtime.stopMenuPreview(this.canvas);
            }
        });
    }

    protected confirmReset() {
        const confirmation = this.dialogs.open(ConfirmationComponent, 'middle', {
            inputs: { heading: 'menu.reset', consequence: 'menu.resetConsequence', action: 'menu.reset' },
            ariaLabel: () => this.i18n.t('menu.reset'),
        });
        confirmation.outputs.confirmed.subscribe(() => this.save.reset());
    }

    private async loadPreview() {
        if (this.destroyRef.destroyed) {
            return;
        }
        this.canvas = this.previewCanvas().nativeElement;
        try {
            await this.runtime.startMenuPreview(this.canvas, this.mode() === 'loading' ? 'Running' : 'Idle');
        }
        catch {
            // The menu works without its preview.
        }
        finally {
            if (!this.destroyRef.destroyed) {
                this.isLoading.set(false);
            }
        }
    }
}
