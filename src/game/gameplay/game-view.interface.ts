import type { PlayerBody } from './characters/character-body.interface';
import type { ArenaWallBody, BossBody } from './enemies/boss/boss-presentation.interface';
import type { EnemyAppearance, EnemyBody } from './enemies/enemy-presentation.interface';
import type { ChestBody, ChestKind, PickupBody, PickupKind } from './loot/loot.interface';
import type { NpcBody, NpcId } from './npcs/npc.interface';
import type { ProjectileBody } from './projectiles/projectile-body.interface';
import type { ProjectileInfos } from './projectiles/projectile-trajectory';
import type { WorldAssetShapes, WorldItemPlacement } from './world/world-items.interface';
import type { WorldLayout } from './world/world-layout';
import type { Position } from '../math/position';

/** Rendering operations implemented by GamePresentation, without game rules. */
export interface GameView {
    createPlayer(position: Position): PlayerBody;
    createEnemy(name: string, appearance: EnemyAppearance, position: Position): EnemyBody;
    createBoss(radius: number, position: Position): BossBody;
    /** The wall rises at once around a circle of this radius. */
    createArenaWall(center: Position, radius: number): ArenaWallBody;
    createNpc(id: NpcId, position: Position): NpcBody;
    createProjectile(id: string, infos: ProjectileInfos, owner: string): ProjectileBody;
    createPickup(id: string, kind: PickupKind, position: Position): PickupBody;
    createChest(id: string, kind: ChestKind, position: Position): ChestBody;
    isEnemySpaceAvailable(name: string, position: Position): boolean;
    readonly worldAssetShapes: WorldAssetShapes;
    initializeWorld(layout: WorldLayout): void;
    loadChunk(chunk: string, items: readonly WorldItemPlacement[]): void;
    unloadChunk(chunk: string, onUnloaded: () => void, shouldUnload: () => boolean): void;
}
