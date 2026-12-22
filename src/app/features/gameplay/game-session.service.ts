import { DestroyRef, inject, Service } from '@angular/core';
import { Subscription } from 'rxjs';
import { GameRuntimeService } from '../../core/game-runtime/game-runtime.service';
import { SaveService } from '../../core/save/save.service';
import { GameUiService } from './game-ui.service';

@Service()
export class GameSessionService {
    private readonly gameUiService = inject(GameUiService);
    private readonly gameRuntimeService = inject(GameRuntimeService);
    private readonly saveService = inject(SaveService);
    private loadingSubscription: Subscription | undefined;
    private session: object | undefined;
    private canvas: HTMLCanvasElement | undefined;

    constructor() {
        const saving = this.gameRuntimeService.profile$.subscribe(profile => {
            if (profile) {
                this.saveService.save(profile);
            }
        });
        inject(DestroyRef).onDestroy(() => {
            this.dispose();
            saving.unsubscribe();
        });
    }

    async start(canvas: HTMLCanvasElement) {
        if (this.session) {
            this.dispose();
        }
        const session = {};
        this.session = session;
        this.canvas = canvas;
        this.gameUiService.initialize();

        try {
            this.gameRuntimeService.createSeed();
            const initialization = this.gameRuntimeService.start(canvas, this.saveService.profile());
            this.loadingSubscription = this.gameRuntimeService.loaded$.subscribe(() => {
                if (this.session === session) {
                    this.gameUiService.finishLoading();
                }
            });
            await initialization;
        }
        catch (error: unknown) {
            if (this.session !== session) {
                return;
            }
            this.dispose();
            this.gameUiService.failLoading(error);
            console.error(error);
        }
    }

    /** Starts a new run, from the village, with the saved profile. */
    async replay() {
        const canvas = this.canvas;
        if (canvas) {
            await this.start(canvas);
        }
    }

    /** Counts as a death: the next day is published, then saved, before this returns. */
    abandonRun() {
        this.gameRuntimeService.send({ type: 'abandonRun' });
    }

    togglePause() {
        const mode = this.gameRuntimeService.mode();
        if (!this.session || this.gameUiService.hasLoadingOverlay() || (mode !== 'playing' && mode !== 'paused')) {
            return;
        }
        this.gameRuntimeService.setPaused(mode === 'playing');
    }

    resume() {
        this.gameRuntimeService.setPaused(false);
    }

    dispose() {
        this.session = undefined;
        this.canvas = undefined;
        this.loadingSubscription?.unsubscribe();
        this.loadingSubscription = undefined;
        this.gameRuntimeService.dispose();
    }
}
