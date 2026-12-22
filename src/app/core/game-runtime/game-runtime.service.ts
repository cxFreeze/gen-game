import { computed, Service, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { debugStats$, gameEvent$, hud$, interaction$, profile$, runState$, worldAnchors$ } from '../../../game/runtime/game-observables';
import { GameRuntime, type DebugSnapshot, type PlayerProfile, type UiCommand, type UiInteraction } from '../../../game/runtime/game-runtime';
import { GameSeed } from '../../../game/runtime/game-seed';
import { MenuRuntime } from '../../../game/runtime/menu-runtime';

export type { GameStats } from '../../../game/runtime/game-stats.interface';
export type {
    ArmoryInteraction, DebugSnapshot, DialogueInteraction, GameEvent, HudItem, HudSnapshot, OfferedItem, PlayerProfile, RunSnapshot, UiCommand, UiInteraction, UpgradeShopInteraction, WorldAnchor,
} from '../../../game/runtime/game-runtime';
export { createPlayerProfile } from '../../../game/runtime/game-runtime';

/** What the screen shows. An interaction opened by the game uses the mode of its kind. */
export type UiMode = 'playing' | 'paused' | 'run-over' | UiInteraction['kind'];

class DebugControls {
    readonly isDuckVisible: boolean = true;
    readonly areTreesVisible: boolean = true;
    readonly isSkyView: boolean = false;
    readonly isInvincible: boolean = false;
}

/** Angular's entry point to the game runtime. UI services never access managers directly. */
@Service()
export class GameRuntimeService {
    private readonly currentSeed = signal('');
    private readonly paused = signal(false);
    private readonly debugControls = signal<Readonly<DebugControls>>(new DebugControls());
    private readonly menuPreviews = new Map<HTMLCanvasElement, MenuRuntime>();

    readonly seed = this.currentSeed.asReadonly();
    readonly stats = toSignal(debugStats$, { requireSync: true });
    readonly hud = toSignal(hud$, { requireSync: true });
    readonly runState = toSignal(runState$, { requireSync: true });
    readonly interaction = toSignal(interaction$, { requireSync: true });
    readonly profile = toSignal(profile$, { requireSync: true });
    /** The latest event. Use `gameEvent$` when every event matters: a signal skips values set in a row. */
    readonly gameEvent = toSignal(gameEvent$, { initialValue: null });
    readonly gameEvent$ = gameEvent$;
    /** Emits every profile to save, without waiting for change detection. */
    readonly profile$ = profile$;
    /** Labels on screen, up to once per frame: write them to the page directly, without a signal. */
    readonly worldAnchors$ = worldAnchors$;
    readonly mode = computed<UiMode>(() => {
        if (this.runState().status !== 'playing') {
            return 'run-over';
        }
        return this.paused() ? 'paused' : this.interaction()?.kind ?? 'playing';
    });
    readonly controls = this.debugControls.asReadonly();

    get loaded$() {
        return GameRuntime.hideLoadingScreen$;
    }

    get isReady() {
        return GameRuntime.isReady;
    }

    createSeed() {
        const seed = new GameSeed().value;
        this.currentSeed.set(seed);
        return seed;
    }

    async startMenuPreview(canvas: HTMLCanvasElement, animation: 'Idle' | 'Running' = 'Idle') {
        this.stopMenuPreview(canvas);
        const preview = new MenuRuntime(canvas, animation);
        this.menuPreviews.set(canvas, preview);
        try {
            await preview.start();
        }
        catch (error: unknown) {
            if (this.menuPreviews.get(canvas) === preview) {
                this.stopMenuPreview(canvas);
            }
            throw error;
        }
    }

    setMenuPreviewAnimation(canvas: HTMLCanvasElement, animation: 'Idle' | 'Running') {
        this.menuPreviews.get(canvas)?.setAnimation(animation);
    }

    stopMenuPreview(canvas?: HTMLCanvasElement) {
        if (canvas) {
            this.menuPreviews.get(canvas)?.dispose();
            this.menuPreviews.delete(canvas);
            return;
        }
        for (const preview of this.menuPreviews.values()) {
            preview.dispose();
        }
        this.menuPreviews.clear();
    }

    start(canvas: HTMLCanvasElement, profile: PlayerProfile) {
        this.paused.set(false);
        this.debugControls.set(new DebugControls());
        return GameRuntime.start(canvas, { profile });
    }

    setPaused(isPaused: boolean) {
        if (!GameRuntime.isReady || (isPaused && this.mode() === 'run-over')) {
            return;
        }
        GameRuntime.setPaused(isPaused);
        this.paused.set(isPaused);
    }

    send(command: UiCommand) {
        if (!GameRuntime.isReady) {
            return;
        }
        GameRuntime.send(command);
        if (command.type === 'debugSetInvincible') {
            this.debugControls.update(controls => ({ ...controls, isInvincible: command.isInvincible }));
        }
    }

    getDebugSnapshot(): DebugSnapshot | null {
        return GameRuntime.getDebugSnapshot();
    }

    dispose() {
        this.stopMenuPreview();
        GameRuntime.dispose();
        this.paused.set(false);
        this.currentSeed.set('');
        this.debugControls.set(new DebugControls());
    }

    hideShadows() {
        if (GameRuntime.isReady) {
            GameRuntime.debug.deleteShadows();
        }
    }

    toggleDuck() {
        if (!GameRuntime.isReady) {
            return;
        }
        const isDuckVisible = GameRuntime.debug.toggleCharMesh();
        this.debugControls.update(controls => ({ ...controls, isDuckVisible }));
        return isDuckVisible;
    }

    toggleTrees() {
        if (!GameRuntime.isReady) {
            return;
        }
        const areTreesVisible = GameRuntime.debug.toggle3ditems();
        this.debugControls.update(controls => ({ ...controls, areTreesVisible }));
        return areTreesVisible;
    }

    toggleSkyView() {
        if (!GameRuntime.isReady) {
            return;
        }
        const isSkyView = GameRuntime.debug.toggleSkyview();
        this.debugControls.update(controls => ({ ...controls, isSkyView }));
        return isSkyView;
    }
}
