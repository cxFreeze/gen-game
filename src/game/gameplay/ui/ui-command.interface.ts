export type DebugCommand =
    | { readonly type: 'debugSetInvincible', readonly isInvincible: boolean }
    /** World coordinates on the ground, kept inside the world. */
    | { readonly type: 'debugTeleport', readonly x: number, readonly y: number }
    | { readonly type: 'debugReturnToVillage' }
    | { readonly type: 'debugClearSave' };

/** Commands carried out by the gameplay session. */
export type GameCommand = DebugCommand;

/** Carried out by the runtime, which owns the player inputs. The world keeps running. */
export interface InputSuspensionCommand {
    readonly type: 'setInputSuspended';
    readonly isSuspended: boolean;
}

export type UiCommand = InputSuspensionCommand | GameCommand;
