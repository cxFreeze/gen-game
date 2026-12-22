import type { Boss } from './boss/boss';
import { Enemy, getEnemyScale } from './enemy';
import { enemyConfig } from './enemy-config';
import { getSeparationPushes, getSurroundAngles } from './enemy-separation';
import type { EnemyTarget } from './enemy-target.interface';
import { EnemyTypes } from './enemy-types';
import { statusConfig } from '../combat/status-effects';
import type { Projectile } from '../projectiles/projectile';
import type { ProjectileSystem } from '../projectiles/projectile-system';
import type { GameView } from '../game-view.interface';
import type { Arena } from '../world/arena';
import type { EnemyAsset } from '../world/asset-types.interface';
import { isInWorldBounds } from '../world/world-bounds';
import { worldConfig } from '../world/world-config';
import { distanceBetween, type Position } from '../../math/position';
import type { DebugEnemy } from '../ui/ui-snapshot.interface';

/** Where an enemy comes from: a slot of a chunk is filled once, and stays empty after a death. */
export interface EnemyOrigin {
    readonly chunk: string;
    readonly slot: string;
    /** Enemies of the same group call each other to combat. */
    readonly groupId?: string | null;
    /** Called by the boss: it fights at once, and leaves no crystals. */
    readonly isServant?: boolean;
}

export interface EnemySpawn extends EnemyOrigin {
    readonly type: EnemyAsset;
    readonly position: Position;
    readonly isElite?: boolean;
    readonly healthMultiplier?: number;
    readonly projectileSpeedMultiplier?: number;
}

export interface EnemyDeath {
    readonly type: EnemyAsset;
    readonly position: Position;
    readonly isElite: boolean;
    readonly groupId: string | null;
    readonly chunk: string;
    readonly slot: string;
    readonly isServant: boolean;
}

const debugChunk = 'debug';

export class EnemySystem {
    /** Shares the targets of the player and the space of the enemies, but leads its own life. */
    boss: Boss | null = null;
    /** While set, no enemy crosses its wall. */
    arena: Arena | null = null;
    private enemyCount = 0;
    private readonly activeEnemies = new Map<Enemy, EnemyOrigin>();
    private readonly chunks = new Map<string, Map<string, Enemy>>();
    private readonly deathListeners = new Set<(death: EnemyDeath) => void>();

    constructor(
        private readonly player: EnemyTarget,
        private readonly projectiles: ProjectileSystem,
        private readonly view: GameView,
        private readonly onChargeImpact?: () => void,
    ) {}

    /** Calls the listener once per enemy killed, at the update that follows. Returns the function that stops it. */
    onEnemyDeath(listener: (death: EnemyDeath) => void): () => void {
        this.deathListeners.add(listener);
        return () => this.deathListeners.delete(listener);
    }

    /** Returns false when there is no room at this position. */
    spawnEnemy(spawn: EnemySpawn): boolean {
        const { type, position, chunk, slot, isElite = false, groupId = null, isServant = false } = spawn;
        // A remembered death must not recreate a model or replay its death effect.
        if (this.chunks.get(chunk)?.get(slot)?.isDead) {
            return true;
        }
        const name = `char-${type}${this.enemyCount++}`;
        const scale = getEnemyScale(isElite);
        const body = this.view.createEnemy(name, { type, isElite, scale, radius: EnemyTypes[type].hitRadius * scale }, position);
        const enemy: Enemy = new Enemy(body, EnemyTypes[type], this.projectiles, {
            isElite,
            healthMultiplier: spawn.healthMultiplier,
            projectileSpeedMultiplier: spawn.projectileSpeedMultiplier,
            canMove: (from, to, bodyRadius) => this.arena?.isMoveAllowed({ x: from.x, y: from.z }, { x: to.x, y: to.z }, bodyRadius) ?? true,
            onCombatStarted: () => this.callGroup(enemy, groupId),
            onChargeImpact: this.onChargeImpact,
        });
        if (!this.view.isEnemySpaceAvailable(name, enemy.position)) {
            enemy.dispose();
            return false;
        }
        this.addEnemy(enemy, { chunk, slot, groupId, isServant });
        if (isServant) {
            enemy.joinCombat();
        }
        return true;
    }

    addEnemy(enemy: Enemy, origin: EnemyOrigin) {
        const records = this.chunks.get(origin.chunk) ?? new Map<string, Enemy>();
        this.chunks.set(origin.chunk, records);
        const previous = records.get(origin.slot);
        if (previous?.isDead) {
            enemy.die();
        }
        else if (previous && this.activeEnemies.has(previous)) {
            enemy.dispose();
            return;
        }
        records.set(origin.slot, enemy);
        if (!enemy.isDead) {
            this.activeEnemies.set(enemy, origin);
        }
    }

    deleteEnemyChunk(chunk: string) {
        for (const enemy of this.chunks.get(chunk)?.values() ?? []) {
            if (!enemy.isDead && !enemy.isFighting) {
                this.activeEnemies.delete(enemy);
                enemy.dispose();
            }
        }
    }

    updateEnemies(deltaTime: number) {
        for (const [enemy, origin] of this.activeEnemies) {
            if (enemy.isDead) {
                this.activeEnemies.delete(enemy);
                this.notifyDeath(enemy, origin);
            }
        }
        const enemies = [...this.activeEnemies.keys()];
        this.surroundPlayer(enemies.filter(enemy => enemy.isFighting));
        const pushes = getSeparationPushes(this.boss && !this.boss.isDead && !this.boss.isAirborne ? [...enemies, this.boss] : enemies);
        enemies.forEach((enemy, index) => enemy.update(this.player, pushes[index], deltaTime));
    }

    private notifyDeath(enemy: Enemy, { chunk, slot, groupId = null, isServant = false }: EnemyOrigin) {
        const { x, y, z } = enemy.position;
        if (enemy.isPoisoned) {
            const { charges, distance } = statusConfig.poison.spread;
            for (const other of this.getTargets()) {
                if (distanceBetween(other.position, enemy.position) <= distance) {
                    other.applyStatus({ poison: charges });
                }
            }
        }
        const death = { type: enemy.type, position: { x, y, z }, isElite: enemy.isElite, groupId, chunk, slot, isServant };
        this.deathListeners.forEach(listener => listener(death));
    }

    private surroundPlayer(fighters: readonly Enemy[]) {
        const { x, z } = this.player.position;
        const angles = getSurroundAngles(fighters.map(({ position }) => Math.atan2(position.x - x, position.z - z)));
        fighters.forEach((enemy, index) => enemy.surroundAngle = angles[index]);
    }

    private callGroup(caller: Enemy, groupId: string | null) {
        if (groupId === null) {
            return;
        }
        for (const [enemy, origin] of this.activeEnemies) {
            if (enemy !== caller && origin.groupId === groupId
                && distanceBetween(enemy.position, caller.position) <= enemyConfig.groupAlertDistance) {
                enemy.joinCombat();
            }
        }
    }

    /** Debug spawn: tries the position, then the places around it. */
    spawnDebugEnemy(type: EnemyAsset, isElite: boolean, position: Position) {
        // Browser scripts can send anything.
        if (!Object.hasOwn(EnemyTypes, type) || !isInWorldBounds(position.x, position.z, worldConfig.safeDrawWorldSize)) {
            return;
        }
        const spawn = { type, isElite, chunk: debugChunk, slot: `${this.enemyCount}` };
        for (const distance of [0, 25, 50, 75]) {
            for (let turn = 0; turn < (distance === 0 ? 1 : 8); turn++) {
                const angle = turn * Math.PI / 4;
                const candidate = { x: position.x + Math.sin(angle) * distance, y: position.y, z: position.z + Math.cos(angle) * distance };
                if (this.spawnEnemy({ ...spawn, position: candidate })) {
                    return;
                }
            }
        }
    }

    killEnemiesAround(position: Position, radius: number) {
        for (const enemy of this.activeEnemies.keys()) {
            if (distanceBetween(enemy.position, position) <= radius) {
                enemy.die();
            }
        }
    }

    /** Debug removal. The enemies of the world come back when their chunk loads again. */
    removeEnemies() {
        for (const enemy of this.activeEnemies.keys()) {
            // A death that has not been announced yet still counts.
            if (!enemy.isDead) {
                this.activeEnemies.delete(enemy);
                enemy.dispose();
            }
        }
    }

    getDebugEnemies(): DebugEnemy[] {
        return this.getLivingEnemies().map(enemy => enemy.getDebugState());
    }

    checkDamageCollisions(projectile: Projectile): boolean {
        for (const enemy of this.getTargets()) {
            if (enemy.checkDamageCollisions(projectile)) {
                return true;
            }
        }
        return false;
    }

    private getLivingEnemies(): Enemy[] {
        return [...this.activeEnemies.keys()].filter(enemy => !enemy.isDead);
    }

    /** Everything that the player can hurt. */
    private getTargets(): Array<Enemy | Boss> {
        return this.boss?.isTargetable ? [this.boss, ...this.getLivingEnemies()] : this.getLivingEnemies();
    }

    get servantCount() {
        return [...this.activeEnemies].filter(([enemy, { isServant }]) => isServant && !enemy.isDead).length;
    }

    killServants() {
        for (const [enemy, { isServant }] of this.activeEnemies) {
            if (isServant) {
                enemy.die();
            }
        }
    }

    /** The closest living enemy, or the boss, among those accepted. */
    findClosestEnemy(position: Position, maxDistance: number, isAccepted: (enemy: Enemy | Boss) => boolean): Enemy | Boss | null {
        let closest: Enemy | Boss | null = null;
        let closestDistance = maxDistance;
        for (const enemy of this.getTargets()) {
            const distance = Math.hypot(enemy.position.x - position.x, enemy.position.z - position.z);
            if (distance <= closestDistance && isAccepted(enemy)) {
                closest = enemy;
                closestDistance = distance;
            }
        }
        return closest;
    }

    /** Hurts the enemies whose body touches a circle, except those of a list. */
    damageAround(position: Position, radius: number, damage: number, excluded: ReadonlySet<object>) {
        for (const enemy of this.getTargets()) {
            const distance = Math.hypot(enemy.position.x - position.x, enemy.position.z - position.z);
            if (distance <= radius + enemy.hitRadius && !excluded.has(enemy)) {
                enemy.takeDamage(damage);
            }
        }
    }

    dispose() {
        for (const records of this.chunks.values()) {
            records.forEach(enemy => enemy.dispose());
        }
        this.activeEnemies.clear();
        this.chunks.clear();
        this.deathListeners.clear();
    }
}
