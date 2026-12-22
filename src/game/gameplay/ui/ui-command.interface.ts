import type { EnemyAsset } from '../world/asset-types.interface';

/** A kind of place to teleport to. */
export type DebugPlaceTarget = 'camp' | 'occupiedHamlet' | 'peacefulHamlet' | 'town' | 'lair';

export type DebugCommand =
    | { readonly type: 'debugSetInvincible', readonly isInvincible: boolean }
    /** World coordinates on the ground, kept inside the world. */
    | { readonly type: 'debugTeleport', readonly x: number, readonly y: number }
    /** Goes to the edge of the closest place of this kind, a cleared one only when no other is left. */
    | { readonly type: 'debugTeleportToPlace', readonly place: DebugPlaceTarget }
    | { readonly type: 'debugReturnToVillage' }
    /** Follows the rules of a hit: the shield absorbs first, and an invulnerable player takes nothing. */
    | { readonly type: 'debugDamagePlayer', readonly damage: number }
    | { readonly type: 'debugHealPlayer', readonly health: number }
    | { readonly type: 'debugAddShield', readonly points: number }
    /** Sets the shield points that come back by themselves. */
    | { readonly type: 'debugSetShieldCapacity', readonly points: number }
    /** Appears at a world position on the ground, or at the closest free place. */
    | { readonly type: 'debugSpawnEnemy', readonly enemy: EnemyAsset, readonly isElite?: boolean, readonly x: number, readonly y: number }
    /** The direction is a world angle in radians; by default 0, the top of the screen. */
    | { readonly type: 'debugSpawnEnemyNearPlayer', readonly enemy: EnemyAsset, readonly isElite?: boolean, readonly distance: number, readonly direction?: number }
    /** Kills like the player would, with everything a death brings. */
    | { readonly type: 'debugKillEnemies', readonly radius: number }
    /** Takes every enemy away without killing it. */
    | { readonly type: 'debugRemoveEnemies' }
    | { readonly type: 'debugClearSave' };

/** Commands carried out by the gameplay session. */
export type GameCommand = DebugCommand;

/** Carried out by the runtime, which owns the player inputs. The world keeps running. */
export interface InputSuspensionCommand {
    readonly type: 'setInputSuspended';
    readonly isSuspended: boolean;
}

export type UiCommand = InputSuspensionCommand | GameCommand;
