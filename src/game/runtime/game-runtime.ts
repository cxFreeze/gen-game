import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene, ScenePerformancePriority } from '@babylonjs/core/scene.js';
import { EMPTY, of } from 'rxjs';
import { Game, type DebugSnapshot, type PlayerProfile, type UiCommand } from '../gameplay/game';
import { PlayerInputs } from '../input/player-inputs';
import { AssetManager } from '../rendering/assets/assets';
import { WorldView } from '../rendering/camera/world-view';
import { GamePresentation } from '../rendering/game-presentation';
import { LightingManager } from '../rendering/lighting/lighting';
import { configureBabylon } from '../rendering/scene/babylon-configuration';
import { Performance } from '../rendering/scene/performance';
import { WorldRenderer } from '../rendering/world/world-renderer';
import { DebugManager } from './debug';
import { GameLifetime } from './game-lifetime';
import { publishDebugStats, publishGameEvent, publishUiSnapshot, publishWorldAnchors, resetDebugStats, resetUiSnapshot } from './game-observables';

export { createPlayerProfile } from '../gameplay/game';
export type {
    ArmoryInteraction, DebugSnapshot, DialogueInteraction, GameEvent, HudItem, HudSnapshot, OfferedItem, PlayerProfile, RunSnapshot, UiCommand, UiInteraction, UpgradeShopInteraction,
} from '../gameplay/game';
export type { WorldAnchor } from '../rendering/ui/world-anchor.interface';

export interface GameStartOptions {
    readonly profile: PlayerProfile;
}

export class GameRuntime {
    private static readonly resizeHandler = () => this._engine?.resize();
    private static lifetime: GameLifetime | undefined;
    private static game: Game | undefined;
    private static presentation: GamePresentation | undefined;
    private static debugManager: DebugManager | undefined;
    private static isPausedByUser = false;
    /** An item panel stops the simulation while it is read. */
    private static isPausedByPanel = false;
    private static isPaused = false;
    private static areInputsSuspendedByCommand = false;
    /** A conversation, a shop or the end of the run takes the keys while the world keeps running. */
    private static areInputsSuspendedByPanel = false;
    private static areInputsSuspended = false;

    public static get debug() {
        if (!this.debugManager) {
            throw new Error('The game debug controls are not initialized');
        }
        return this.debugManager;
    }

    public static get hideLoadingScreen$() {
        return this.lifetime?.loaded$ ?? EMPTY;
    }

    public static get disposed$() {
        return this.lifetime?.disposed$ ?? of(undefined);
    }

    public static get isReady() {
        return this.lifetime?.isReady ?? false;
    }

    public static finishLoading() {
        this.lifetime?.finishLoading();
    }

    public static schedule(callback: () => void, milliseconds: number) {
        this.lifetime?.schedule(callback, milliseconds);
    }

    public static setPaused(isPaused: boolean) {
        if (this.isReady) {
            this.isPausedByUser = isPaused;
            this.updatePause();
        }
    }

    private static updatePause() {
        const isPaused = this.isPausedByUser || this.isPausedByPanel;
        if (this.isPaused === isPaused) {
            return;
        }
        this.isPaused = isPaused;
        this.lifetime?.setPaused(isPaused);
        PlayerInputs.setPaused(isPaused);
        if (!isPaused) {
            this._scene?.resetLastAnimationTimeFrame();
        }
    }

    private static updateInputSuspension() {
        const areSuspended = this.areInputsSuspendedByCommand || this.areInputsSuspendedByPanel;
        if (this.areInputsSuspended !== areSuspended) {
            this.areInputsSuspended = areSuspended;
            PlayerInputs.setSuspended(areSuspended);
        }
    }

    /** Carries out an interface command. Ignored when no session is running. */
    public static send(command: UiCommand) {
        if (!this.game) {
            return;
        }
        if (command.type === 'setInputSuspended') {
            this.areInputsSuspendedByCommand = command.isSuspended;
        }
        else {
            this.game.send(command);
        }
        this.publishUi(this.game);
    }

    public static getDebugSnapshot(): DebugSnapshot | null {
        return this.game?.getDebugSnapshot() ?? null;
    }

    private static publishUi(game: Game) {
        const snapshot = game.getUiSnapshot();
        publishUiSnapshot(snapshot);
        game.takeEvents().forEach(publishGameEvent);
        const panel = snapshot.interaction?.kind;
        this.isPausedByPanel = panel === 'item';
        this.updatePause();
        this.areInputsSuspendedByPanel = panel === 'dialogue' || panel === 'shop' || snapshot.runState.status !== 'playing';
        this.updateInputSuspension();
    }

    private static _scene: Scene | undefined;
    public static get scene() {
        if (!this._scene) {
            throw new Error('The game scene is not initialized');
        }
        return this._scene;
    }

    private static _engine: Engine | undefined;
    public static get engine() {
        if (!this._engine) {
            throw new Error('The game engine is not initialized');
        }
        return this._engine;
    }

    public static async start(canvas: HTMLCanvasElement, options: GameStartOptions) {
        this.dispose();
        const lifetime = new GameLifetime();
        this.lifetime = lifetime;

        try {
            await this.initialize(canvas, options, lifetime.signal);
        }
        catch (error: unknown) {
            if (this.lifetime === lifetime) {
                this.dispose();
            }
            throw error;
        }
    }

    private static async initialize(canvas: HTMLCanvasElement, options: GameStartOptions, signal: AbortSignal) {
        configureBabylon();
        const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, powerPreference: 'high-performance' });
        this._engine = engine;
        const scene = new Scene(engine, { useGeometryUniqueIdsMap: true });
        this._scene = scene;

        this._scene.useRightHandedSystem = true;
        this._scene.collisionsEnabled = true;
        this._scene.performancePriority = ScenePerformancePriority.Intermediate;
        // Intermediate priority makes every new mesh skip frustum culling; keep culling on.
        this._scene.onNewMeshAddedObservable.add((mesh) => {
            mesh.alwaysSelectAsActiveMesh = false;
        });
        this._scene.blockMaterialDirtyMechanism = true;
        // The ground covers the whole view, so the color buffer is never cleared.
        this._scene.autoClear = false;
        // The depth buffer must be: once the optimizer turns the post-processes off at a low frame rate,
        // nothing else clears it, and the previous frame would show through as ghosts.
        this._scene.autoClearDepthAndStencil = true;


        Performance.setPerformance(this.engine.getFps());

        const lightingManager = LightingManager.getInstance();
        lightingManager.createLightning();
        await AssetManager.loadAssets(scene, signal);
        signal.throwIfAborted();


        const presentation = new GamePresentation();
        this.presentation = presentation;
        const game = new Game(presentation, options.profile);
        this.game = game;
        this.publishUi(game);

        const worldManager = new WorldView(presentation.playerView);

        worldManager.generateWorld();
        this.debugManager = new DebugManager(presentation.playerView, worldManager);
        PlayerInputs.init(canvas);
        this.hideLoadingScreen$.subscribe(() => game.onLoaded());

        engine.runRenderLoop(() => {
            if (signal.aborted || this.isPaused) {
                return;
            }
            const frameStartTime = performance.now();
            scene.render(false);
            // Before the camera moves, so that the labels match the image.
            if (scene.activeCamera) {
                publishWorldAnchors(presentation.getWorldAnchors(scene.activeCamera));
            }
            const time = engine.getDeltaTime();
            PlayerInputs.checkInputs();
            worldManager.present(game.update(PlayerInputs.getCommands(), time));
            this.publishUi(game);

            if (engine.frameId % 10 === 0) {
                publishDebugStats({
                    fps: Math.round(engine.getFps()),
                    frameTime: performance.now() - frameStartTime,
                    worldX: worldManager.worldX,
                    worldY: worldManager.worldY,
                    meshCount: scene.meshes.length,
                    polygonCount: Math.round(scene.getTotalVertices() / 3),
                });
            }
        });

        window.addEventListener('resize', this.resizeHandler);
    }

    public static dispose() {
        this.isPausedByUser = false;
        this.isPausedByPanel = false;
        this.isPaused = false;
        this.areInputsSuspendedByCommand = false;
        this.areInputsSuspendedByPanel = false;
        this.areInputsSuspended = false;
        window.removeEventListener('resize', this.resizeHandler);
        this._engine?.stopRenderLoop();
        this.lifetime?.dispose();
        this.lifetime = undefined;
        this.game?.dispose();
        this.game = undefined;
        this.presentation?.dispose();
        this.presentation = undefined;
        PlayerInputs.dispose();
        this.debugManager = undefined;
        WorldRenderer.dispose();
        LightingManager.dispose();
        Performance.dispose();
        AssetManager.dispose();
        this._scene?.dispose();
        this._engine?.dispose();
        this._scene = undefined;
        this._engine = undefined;
        resetDebugStats();
        resetUiSnapshot();
    }
}
