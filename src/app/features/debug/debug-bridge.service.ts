import { inject, isDevMode, Service } from '@angular/core';
import { GameRuntimeService, type DebugSnapshot, type PlayerProfile, type RunSnapshot, type UiCommand, type UiMode } from '../../core/game-runtime/game-runtime.service';
import { SaveService } from '../../core/save/save.service';

export interface DebugBridgeSnapshot {
    /** False until the game has loaded; commands are ignored until then. */
    readonly isReady: boolean;
    readonly mode: UiMode;
    readonly runStatus: RunSnapshot['status'];
    /** The day of the profile: the next one as soon as a run has ended. */
    readonly day: number;
    /** Null without a session. */
    readonly run: DebugSnapshot['run'] | null;
    /** The one of the session, otherwise the saved one. */
    readonly profile: PlayerProfile;
    readonly isControlsHintVisible: boolean;
    readonly seed: string;
    readonly player: DebugSnapshot['player'] | null;
    readonly crystals: number;
    readonly items: DebugSnapshot['items'];
    readonly pickups: DebugSnapshot['pickups'];
    readonly chests: DebugSnapshot['chests'];
    readonly enemyCount: number;
    readonly enemies: DebugSnapshot['enemies'];
    readonly boss: DebugSnapshot['boss'] | null;
    readonly places: DebugSnapshot['places'];
    readonly npcs: DebugSnapshot['npcs'];
    readonly interaction: DebugSnapshot['interaction'];
    readonly upgrades: DebugSnapshot['upgrades'];
    readonly armory: DebugSnapshot['armory'] | null;
    readonly hasSeenIntro: boolean;
}

export interface DebugBridge {
    snapshot(): DebugBridgeSnapshot;
    send(command: UiCommand): void;
}

declare global {
    interface Window {
        ggDebug?: DebugBridge;
    }
}

/** Exposes the game to browser scripts as `window.ggDebug`, in development mode only. */
@Service()
export class DebugBridgeService {
    private readonly gameRuntime = inject(GameRuntimeService);
    private readonly save = inject(SaveService);

    install() {
        if (!isDevMode()) {
            return;
        }
        window.ggDebug = {
            snapshot: () => this.createSnapshot(),
            send: command => this.gameRuntime.send(command),
        };
    }

    private createSnapshot(): DebugBridgeSnapshot {
        const game = this.gameRuntime.getDebugSnapshot();
        const profile = game?.profile ?? this.save.profile();
        return {
            isReady: this.gameRuntime.isReady,
            mode: this.gameRuntime.mode(),
            runStatus: this.gameRuntime.runState().status,
            day: profile.day,
            run: game?.run ?? null,
            profile,
            isControlsHintVisible: game?.isControlsHintVisible ?? false,
            seed: this.gameRuntime.seed(),
            player: game?.player ?? null,
            crystals: game?.crystals ?? 0,
            items: game?.items ?? [],
            pickups: game?.pickups ?? [],
            chests: game?.chests ?? [],
            enemyCount: game?.enemies.length ?? 0,
            enemies: game?.enemies ?? [],
            boss: game?.boss ?? null,
            places: game?.places ?? [],
            npcs: game?.npcs ?? [],
            interaction: game?.interaction ?? null,
            upgrades: game?.upgrades ?? [],
            armory: game?.armory ?? null,
            hasSeenIntro: game?.hasSeenIntro ?? false,
        };
    }
}
