import { Player, type PlayerCommands } from './player/player';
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

/** The roll gauge is published in steps rather than on every frame. */
const rollChargeSteps = 20;

export class Game {
    readonly player;
    private readonly enemies;
    private readonly projectiles;
    private readonly world;
    private readonly spawn = new WorldState();
    private readonly events: GameEvent[] = [];
    private gameTime = Date.now();

    constructor(view: GameView, private profile: PlayerProfile) {
        const layout = new WorldLayout();
        this.projectiles = new ProjectileSystem(view, () => this.gameTime);
        const playerBody = view.createPlayer({ x: this.spawn.playerInitX, y: 0, z: this.spawn.playerInitY });
        this.player = new Player(playerBody, this.projectiles);
        this.enemies = new EnemySystem(this.player, this.projectiles, view);
        this.world = new World(layout, view, this.enemies);
        this.world.update(this.player.position, 0);
    }

    update(commands: PlayerCommands, deltaTime: number) {
        this.gameTime += deltaTime;
        this.player.update(commands, deltaTime);
        this.projectiles.update(this.player, this.enemies, deltaTime);
        this.enemies.updateEnemies(deltaTime);
        this.world.update(this.player.position, deltaTime);
        return { playerPosition: this.player.position };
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
            case 'debugDamagePlayer':
                this.player.takeDamage(command.damage);
                break;
            case 'debugHealPlayer':
                this.player.heal(command.health);
                break;
            case 'debugAddShield':
                this.player.addTemporaryShield(command.points);
                break;
            case 'debugSetShieldCapacity':
                this.player.setStatModifiers([{ stat: 'shieldCapacity', add: command.points > 0 ? command.points : 0 }]);
                break;
            case 'debugSpawnEnemy':
                this.enemies.spawnDebugEnemy(command.enemy, command.isElite ?? false, { x: command.x, y: 0, z: command.y });
                break;
            case 'debugSpawnEnemyNearPlayer': {
                const { x, z } = this.player.position;
                const { distance, direction = 0 } = command;
                this.enemies.spawnDebugEnemy(command.enemy, command.isElite ?? false,
                    { x: x + Math.sin(direction) * distance, y: 0, z: z + Math.cos(direction) * distance });
                break;
            }
            case 'debugKillEnemies':
                this.enemies.killEnemiesAround(this.player.position, command.radius);
                break;
            case 'debugRemoveEnemies':
                this.enemies.removeEnemies();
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
                shield: this.player.shieldPoints,
                rollCharge: Math.floor(this.player.rollCharge * rollChargeSteps) / rollChargeSteps,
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
        return {
            player: {
                ...this.player.getDebugState(),
                projectiles: { player: this.projectiles.countByFaction('player'), enemy: this.projectiles.countByFaction('enemy') },
            },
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
