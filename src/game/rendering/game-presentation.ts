import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import type { GameView } from '../gameplay/game-view.interface';
import type { EnemyAppearance } from '../gameplay/enemies/enemy-presentation.interface';
import type { WorldItemPlacement } from '../gameplay/world/world-items.interface';
import type { WorldLayout } from '../gameplay/world/world-layout';
import type { ChestKind, PickupKind } from '../gameplay/loot/loot.interface';
import type { NpcId } from '../gameplay/npcs/npc.interface';
import type { ProjectileInfos } from '../gameplay/projectiles/projectile-trajectory';
import type { Position } from '../math/position';
import type { CharacterView } from './characters/character-view';
import { BossView } from './characters/boss-view';
import { EnemyView } from './characters/enemy-view';
import { MonsterView } from './characters/monster-view';
import { NpcView } from './characters/npc-view';
import { PlayerView } from './characters/player-view';
import { ArenaWallView } from './effects/arena-wall-view';
import { ImpactEffects } from './effects/impact-effects';
import { ChestView } from './loot/chest-view';
import { PickupView } from './loot/pickup-view';
import { ProjectileView } from './projectiles/projectile-view';
import type { WorldAnchor } from './ui/world-anchor.interface';
import { getWorldAnchors } from './ui/world-anchors';
import { AssetShapes } from './world/asset-shapes';
import { WorldRenderer } from './world/world-renderer';

/** Creates physical bodies and presents the world; entity lifecycles belong to gameplay. */
export class GamePresentation implements GameView {
    private readonly characters = new Map<string, CharacterView>();
    private readonly npcs = new Map<NpcId, NpcView>();
    private readonly projectiles = new Map<string, ProjectileView>();
    readonly impacts = new ImpactEffects();
    readonly worldAssetShapes = new AssetShapes();

    get playerView(): PlayerView {
        const view = this.characters.get('player');
        if (!(view instanceof PlayerView)) {
            throw new Error('The player view is not initialized');
        }
        return view;
    }

    createPlayer(position: Position): PlayerView {
        const view = new PlayerView(position, this);
        this.characters.set('player', view);
        return view;
    }

    createEnemy(name: string, appearance: EnemyAppearance, position: Position): EnemyView {
        const view = new EnemyView(name, appearance, position, this);
        this.characters.set(name, view);
        return view;
    }

    createBoss(radius: number, position: Position): BossView {
        const view = new BossView('char-king-blob', radius, position, this);
        this.characters.set(view.name, view);
        return view;
    }

    createArenaWall(center: Position, radius: number): ArenaWallView {
        return new ArenaWallView(center, radius);
    }

    createNpc(id: NpcId, position: Position): NpcView {
        const view = new NpcView(id, position);
        this.npcs.set(id, view);
        return view;
    }

    createProjectile(id: string, infos: ProjectileInfos, owner: string): ProjectileView {
        const character = this.characters.get(owner);
        if (!character) {
            throw new Error(`Character view not found: ${owner}`);
        }
        const view = new ProjectileView(id, infos, character.getShotOrigin(infos.direction, infos.radius), this);
        this.projectiles.set(id, view);
        return view;
    }

    createPickup(id: string, kind: PickupKind, position: Position): PickupView {
        return new PickupView(id, kind, position, this.impacts);
    }

    createChest(id: string, kind: ChestKind, position: Position): ChestView {
        return new ChestView(id, kind, position, this.impacts);
    }

    /** The labels to show over the image drawn by this camera. */
    getWorldAnchors(camera: Camera): WorldAnchor[] {
        return getWorldAnchors(this.npcs.values(), camera);
    }

    removeCharacter(name: string) {
        this.characters.delete(name);
    }

    removeProjectile(id: string) {
        this.projectiles.delete(id);
    }

    isEnemySpaceAvailable(name: string, position: Position): boolean {
        const view = this.characters.get(name);
        return !!view && WorldRenderer.getInstance().isSpaceAvailable(view.mesh, position.x, position.z);
    }

    /** Tells whether a circle on the ground touches the collider of an enemy that blocks the way. */
    isTouchingEnemy(position: Position, radius: number): boolean {
        for (const view of this.characters.values()) {
            if (view instanceof MonsterView && view.mesh.checkCollisions
                && Math.hypot(view.position.x - position.x, view.position.z - position.z) <= radius + view.radius) {
                return true;
            }
        }
        return false;
    }

    initializeWorld(layout: WorldLayout) {
        WorldRenderer.initialize(layout);
    }

    loadChunk(chunk: string, items: readonly WorldItemPlacement[]) {
        WorldRenderer.getInstance().loadChunk(chunk, items);
    }

    unloadChunk(chunk: string, onUnloaded: () => void, shouldUnload: () => boolean) {
        WorldRenderer.getInstance().unloadChunk(chunk, onUnloaded, shouldUnload);
    }

    dispose() {
        for (const view of this.projectiles.values()) {
            view.dispose();
        }
        for (const view of this.characters.values()) {
            view.dispose();
        }
        this.impacts.dispose();
    }
}
