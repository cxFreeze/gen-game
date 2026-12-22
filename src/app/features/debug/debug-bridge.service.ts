import { inject, isDevMode, Service } from '@angular/core';
import { GameRuntimeService, type DebugSnapshot, type RunState, type UiCommand, type UiMode } from '../../core/game-runtime/game-runtime.service';

export interface DebugBridgeSnapshot {
    /** False until the game has loaded; commands are ignored until then. */
    readonly isReady: boolean;
    readonly mode: UiMode;
    readonly runStatus: RunState['status'];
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
        return {
            isReady: this.gameRuntime.isReady,
            mode: this.gameRuntime.mode(),
            runStatus: this.gameRuntime.runState().status,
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
