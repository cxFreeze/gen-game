import { Player, type PlayerCommands } from './player/player';
import { playerConfig } from './player/player-config';
import { EnemySystem } from './enemies/enemy-system';
import { ProjectileSystem } from './projectiles/projectile-system';
import { WorldState } from './world/world-state';
import { WorldLayout } from './world/world-layout';
import { World } from './world/world';
import { createPlayerProfile } from './progression/player-profile';
import type { PlayerProfile } from './progression/player-profile.interface';
import type { GameCommand } from './ui/ui-command.interface';
import type { DebugSnapshot, GameEvent, UiSnapshot } from './ui/ui-snapshot.interface';
import type { GameView } from './game-view.interface';

// The runtime only knows this module, so it relays the data shared with the interface.
export { createPlayerProfile };
export type { PlayerProfile };
export type { UiCommand } from './ui/ui-command.interface';
export type { DebugSnapshot, GameEvent, HudSnapshot, RunState, UiInteraction, UiSnapshot } from './ui/ui-snapshot.interface';

export class Game {
    readonly player;
    private readonly enemies;
    private readonly projectiles;
    private readonly world;
    private readonly spawn = new WorldState();
    private readonly events: GameEvent[] = [];
    private gameTime = Date.now();

    constructor(view: GameView, private profile: PlayerProfile) {
        const layout = new WorldLayout(this.spawn);
        this.projectiles = new ProjectileSystem(view, () => this.gameTime);
        const playerBody = view.createPlayer({ x: this.spawn.playerInitX, y: 0, z: this.spawn.playerInitY }, playerConfig.stats.range);
        this.player = new Player(playerBody, this.projectiles);
        this.enemies = new EnemySystem(this.player, this.projectiles, view);
        this.world = new World(layout, view, this.enemies);
        this.world.update(this.player.position, 0);
    }

    update(commands: PlayerCommands, deltaTime: number) {
        this.gameTime += deltaTime;
        const frame = this.player.update(commands, deltaTime);
        this.projectiles.updatePositions(this.player, this.enemies);
        this.enemies.updateEnemies(deltaTime);
        this.world.update(this.player.position, deltaTime);
        return { playerPosition: this.player.position, isMoving: frame.isMoving };
    }

    send(command: GameCommand) {
        switch (command.type) {
            case 'debugSetInvincible':
                this.player.isInvincible = command.isInvincible;
                break;
            case 'debugTeleport':
                this.player.teleport(command.x, command.y);
                break;
            case 'debugReturnToVillage':
                this.player.teleport(this.spawn.playerInitX, this.spawn.playerInitY);
                break;
            case 'debugClearSave':
                this.profile = createPlayerProfile();
                break;
        }
    }

    getUiSnapshot(): UiSnapshot {
        return {
            hud: {
                health: this.player.health,
                maxHealth: this.player.maxHealth,
                shield: 0,
                crystals: this.profile.crystals,
                items: [],
                boss: null,
                prompt: null,
            },
            runState: { status: this.player.isDead ? 'dead' : 'playing' },
            interaction: null,
            profile: this.profile,
        };
    }

    /** Returns the events since the last call; each one is delivered once. */
    takeEvents(): GameEvent[] {
        return this.events.splice(0);
    }

    getDebugSnapshot(): DebugSnapshot {
        const { position, health, maxHealth, isInvincible } = this.player;
        return {
            player: { x: position.x, y: position.z, health, maxHealth, isInvincible },
            enemies: this.enemies.getDebugEnemies(),
        };
    }

    dispose() {
        this.world.dispose();
        this.projectiles.dispose();
        this.enemies.dispose();
        this.player.dispose();
    }
}
