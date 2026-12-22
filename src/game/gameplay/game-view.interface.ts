import type { PlayerBody } from './characters/character-body.interface';
import type { EnemyAppearance, EnemyBody } from './enemies/enemy-presentation.interface';
import type { ProjectileBody } from './projectiles/projectile-body.interface';
import type { ProjectileInfos } from './projectiles/projectile-trajectory';
import type { WorldAssetShapes, WorldItemPlacement } from './world/world-items.interface';
import type { WorldLayout } from './world/world-layout';
import type { Position } from '../math/position';

/** Rendering operations implemented by GamePresentation, without game rules. */
export interface GameView {
    createPlayer(position: Position): PlayerBody;
    createEnemy(name: string, appearance: EnemyAppearance, position: Position): EnemyBody;
    createProjectile(id: string, infos: ProjectileInfos, owner: string): ProjectileBody;
    isEnemySpaceAvailable(name: string, position: Position): boolean;
    readonly worldAssetShapes: WorldAssetShapes;
    initializeWorld(layout: WorldLayout): void;
    loadChunk(chunk: string, items: readonly WorldItemPlacement[]): void;
    unloadChunk(chunk: string, onUnloaded: () => void, shouldUnload: () => boolean): void;
}
