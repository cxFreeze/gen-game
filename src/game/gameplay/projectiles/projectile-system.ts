import { Projectile } from './projectile';
import { projectileConfig } from './projectile-config';
import type { ProjectileInfos } from './projectile-trajectory';
import type { Faction } from '../combat/faction.interface';
import type { GameView } from '../game-view.interface';
import { MathUtils } from '../../math/math';
import type { Position } from '../../math/position';
import type { Player } from '../player/player';
import type { EnemySystem } from '../enemies/enemy-system';
import { isInVillage } from '../world/safe-zone';

export class ProjectileSystem {
    /** From the oldest to the newest. */
    private projectiles: Projectile[] = [];
    private count = 0;

    constructor(
        private readonly view: GameView,
        readonly getTime: () => number = () => Date.now(),
        private readonly onExplosion?: () => void,
    ) {}

    createProjectile(infos: ProjectileInfos, owner: string) {
        if (this.projectiles.length >= projectileConfig.maxCount) {
            this.projectiles.shift()?.dispose();
        }
        const projectile = new Projectile(infos, this.view.createProjectile(`projectile-${++this.count}`, infos, owner));
        this.projectiles.push(projectile);
        return projectile;
    }

    update(player: Player, enemies: EnemySystem, deltaTime: number) {
        for (const projectile of this.projectiles) {
            this.steer(projectile, enemies, deltaTime);
            projectile.update(deltaTime);
            if (projectile.faction === 'enemy' && isInVillage({ x: projectile.position.x, y: projectile.position.z })) {
                projectile.dispose();
                continue;
            }
            const targets = projectile.faction === 'player' ? enemies : player;
            let isGoingOn = true;
            while (isGoingOn && targets.checkDamageCollisions(projectile)) {
                isGoingOn = this.goOnAfterHit(projectile, enemies);
            }
            if (projectile.isDestroyed) {
                continue;
            }
            if (projectile.hasHitObstacle) {
                this.explode(projectile, enemies);
                projectile.destroy();
            }
            else if (projectile.hasReachedLimit) {
                projectile.dispose();
            }
        }
        this.projectiles = this.projectiles.filter(projectile => !projectile.isDestroyed);
    }

    /** Returns true when the projectile keeps its way, and may still touch another character on this frame. */
    private goOnAfterHit(projectile: Projectile, enemies: EnemySystem): boolean {
        this.explode(projectile, enemies);
        if (projectile.pierce()) {
            projectile.showImpact();
            return true;
        }
        const target = projectile.canRicochet
            ? this.findNextTarget(projectile, enemies, projectileConfig.ricochet.maxDistance) : null;
        if (target) {
            projectile.showImpact();
            projectile.ricochet(target);
        }
        else {
            projectile.destroy();
        }
        return false;
    }

    private explode(projectile: Projectile, enemies: EnemySystem) {
        const ratio = projectile.effects?.explosionDamage ?? 0;
        if (ratio > 0) {
            enemies.damageAround(projectile.position, projectileConfig.explosionRadius, projectile.damage * ratio, projectile.hitTargets);
            this.onExplosion?.();
        }
    }

    private steer(projectile: Projectile, enemies: EnemySystem, deltaTime: number) {
        if (!projectile.isReadyToTurn(deltaTime)) {
            return;
        }
        const { maxDistance, maxAngle } = projectileConfig.homing;
        const { x, z } = projectile.position;
        const target = this.findNextTarget(projectile, enemies, maxDistance, position =>
            Math.abs(MathUtils.angleDifference(projectile.direction, Math.atan2(position.x - x, position.z - z))) <= maxAngle);
        if (target) {
            projectile.turnToward(target);
        }
    }

    /** The closest enemy that the projectile has not hit yet. */
    private findNextTarget(projectile: Projectile, enemies: EnemySystem, maxDistance: number, isReachable: (position: Position) => boolean = () => true) {
        return enemies.findClosestEnemy(projectile.position, maxDistance, enemy =>
            !projectile.hitTargets.has(enemy) && isReachable(enemy.position))?.position ?? null;
    }

    /** Makes every projectile vanish, without an impact. */
    clear() {
        this.projectiles.forEach(projectile => projectile.dispose());
        this.projectiles = [];
    }

    countByFaction(faction: Faction) {
        return this.projectiles.filter(projectile => projectile.faction === faction).length;
    }

    dispose() {
        this.clear();
    }
}
