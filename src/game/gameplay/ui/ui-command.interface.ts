import type { BossAttackKind } from '../enemies/boss/boss-presentation.interface';
import type { ItemId } from '../items/item-definitions';
import type { ChestKind, PickupKind } from '../loot/loot.interface';
import type { NpcId } from '../npcs/npc.interface';
import type { UpgradeId } from '../progression/player-profile.interface';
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
    /** In front of an NPC, close enough to talk. */
    | { readonly type: 'debugTeleportToNpc', readonly npc: NpcId }
    /** The introduction will play again at the next start, or when talking to the mayor. */
    | { readonly type: 'debugResetIntro' }
    /** For free, within the limits of the upgrade. */
    | { readonly type: 'debugSetUpgradeLevel', readonly upgrade: UpgradeId, readonly level: number }
    | { readonly type: 'debugClearSave' }
    /** Kills the player at once, even invincible. */
    | { readonly type: 'debugKillPlayer' }
    /** Wins the run, as the opening of the boss chest does. */
    | { readonly type: 'debugWinRun' }
    /** From 1. The day of the current run keeps its number in the summary. */
    | { readonly type: 'debugSetDay', readonly day: number }
    /** Wakes the boss and closes its arena, wherever the player is. */
    | { readonly type: 'debugStartBossFight' }
    /** In points, or as a ratio of its maximum when there are no points. At least 1 point is left. */
    | { readonly type: 'debugSetBossHealth', readonly health?: number, readonly ratio?: number }
    /** The next attack, whatever the phase and the previous one. */
    | { readonly type: 'debugForceBossAttack', readonly attack: BossAttackKind }
    /** With everything its death brings. */
    | { readonly type: 'debugKillBoss' }
    /** Adds milliseconds to the time of the fight, without playing them. */
    | { readonly type: 'debugAdvanceBossFight', readonly duration: number };

/** Takes one of the items offered by the current interaction, or leaves them all for good. */
export type ItemCommand =
    | { readonly type: 'takeItem', readonly index: number }
    | { readonly type: 'declineItem' };

/** The game checks the crystals and the limits: a refused purchase changes nothing. */
export type PurchaseCommand =
    | { readonly type: 'purchaseUpgrade', readonly id: UpgradeId }
    /** One of the items of the armorer, by its position in the offer. */
    | { readonly type: 'chooseArmoryItem', readonly index: number };

export type ConversationCommand =
    /** The last page has been read: opens the service of the NPC, if any, otherwise ends the conversation. */
    | { readonly type: 'continueInteraction' }
    /** Leaves the conversation or the shop at once. */
    | { readonly type: 'endInteraction' };

/** Ends the run as a death does. The interface then starts a new session or leaves the game. */
export interface AbandonRunCommand {
    readonly type: 'abandonRun';
}

/** Commands carried out by the gameplay session. */
export type GameCommand = DebugCommand | AbandonRunCommand | ItemCommand | PurchaseCommand | ConversationCommand;

/** Carried out by the runtime, which owns the player inputs. The world keeps running. */
export interface InputSuspensionCommand {
    readonly type: 'setInputSuspended';
    readonly isSuspended: boolean;
}

export type UiCommand = InputSuspensionCommand | GameCommand;
