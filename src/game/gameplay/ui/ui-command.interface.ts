export type DebugCommand =
    | { readonly type: 'debugSetInvincible', readonly isInvincible: boolean }
    /** World coordinates on the ground, kept inside the world. */
    | { readonly type: 'debugTeleport', readonly x: number, readonly y: number }
    | { readonly type: 'debugReturnToVillage' }
    /** Follows the rules of a hit: the shield absorbs first, and an invulnerable player takes nothing. */
    | { readonly type: 'debugDamagePlayer', readonly damage: number }
    | { readonly type: 'debugHealPlayer', readonly health: number }
    | { readonly type: 'debugAddShield', readonly points: number }
    /** Sets the shield points that come back by themselves. */
    | { readonly type: 'debugSetShieldCapacity', readonly points: number }
    | { readonly type: 'debugClearSave' };

/** Commands carried out by the gameplay session. */
export type GameCommand = DebugCommand;

/** Carried out by the runtime, which owns the player inputs. The world keeps running. */
export interface InputSuspensionCommand {
    readonly type: 'setInputSuspended';
    readonly isSuspended: boolean;
}

export type UiCommand = InputSuspensionCommand | GameCommand;
