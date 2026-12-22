import { Projectile } from './projectile';
import type { ProjectileInfos } from './projectile-trajectory';
import type { Faction } from '../combat/faction.interface';
import type { GameView } from '../game-view.interface';
import type { Player } from '../player/player';
import type { EnemySystem } from '../enemies/enemy-system';
import { isInVillage } from '../world/safe-zone';

const maxProjectileCount = 300;

export class ProjectileSystem {
    /** From the oldest to the newest. */
    private projectiles: Projectile[] = [];
    private count = 0;

    constructor(private readonly view: GameView, readonly getTime: () => number = () => Date.now()) {}

    createProjectile(infos: ProjectileInfos, owner: string) {
        if (this.projectiles.length >= maxProjectileCount) {
            this.projectiles.shift()?.dispose();
        }
        const projectile = new Projectile(infos, this.view.createProjectile(`projectile-${++this.count}`, infos, owner));
        this.projectiles.push(projectile);
        return projectile;
    }

    update(player: Player, enemies: EnemySystem, deltaTime: number) {
        for (const projectile of this.projectiles) {
            projectile.update(deltaTime);
            if (projectile.faction === 'enemy' && isInVillage({ x: projectile.position.x, y: projectile.position.z })) {
                projectile.dispose();
                continue;
            }
            const targets = projectile.faction === 'player' ? enemies : player;
            if (targets.checkDamageCollisions(projectile) || projectile.hasHitObstacle) {
                projectile.destroy();
            }
            else if (projectile.hasReachedLimit) {
                projectile.dispose();
            }
        }
        this.projectiles = this.projectiles.filter(projectile => !projectile.isDestroyed);
    }

    countByFaction(faction: Faction) {
        return this.projectiles.filter(projectile => projectile.faction === faction).length;
    }

    dispose() {
        this.projectiles.forEach(projectile => projectile.dispose());
        this.projectiles = [];
    }
}
