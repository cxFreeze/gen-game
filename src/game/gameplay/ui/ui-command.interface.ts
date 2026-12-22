import type { ItemId } from '../items/item-definitions';
import type { ChestKind, PickupKind } from '../loot/loot.interface';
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
    /** Puts an item in the inventory, without a panel. Nothing happens when every copy is already held. */
    | { readonly type: 'debugGiveItem', readonly item: ItemId }
    | { readonly type: 'debugGiveRandomItem' }
    | { readonly type: 'debugAddCrystals', readonly amount: number }
    /** The distance is 80 by default, out of reach; the direction is a world angle, 0 by default. */
    | { readonly type: 'debugSpawnPickup', readonly pickup: PickupKind, readonly distance?: number, readonly direction?: number }
    /** The distance is 50 by default. */
    | { readonly type: 'debugSpawnChest', readonly chest: ChestKind, readonly distance?: number, readonly direction?: number }
    /** The closest closed chest of the loaded chunks, whatever its distance. */
    | { readonly type: 'debugOpenChest' }
    | { readonly type: 'debugClearSave' };

/** Takes one of the items offered by the current interaction. */
export interface TakeItemCommand {
    readonly type: 'takeItem';
    readonly index: number;
}

/** Commands carried out by the gameplay session. */
export type GameCommand = DebugCommand | TakeItemCommand;

/** Carried out by the runtime, which owns the player inputs. The world keeps running. */
export interface InputSuspensionCommand {
    readonly type: 'setInputSuspended';
    readonly isSuspended: boolean;
}

export type UiCommand = InputSuspensionCommand | GameCommand;
