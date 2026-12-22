import { Character } from '../characters/character';
import { StatusEffects, type StatusCharges } from '../combat/status-effects';
import type { Projectile } from '../projectiles/projectile';
import type { ProjectileSystem } from '../projectiles/projectile-system';
import type { DebugEnemy } from '../ui/ui-snapshot.interface';
import { Random } from '../../math/random';
import type { Position } from '../../math/position';
import { enemyBehaviors } from './behaviors/enemy-behaviors';
import { EnemyAttack } from './enemy-attack';
import { EnemyBrain, type EnemyBrainBody } from './enemy-brain';
import { enemyConfig } from './enemy-config';
import type { EnemyBody } from './enemy-presentation.interface';
import type { SeparationPush } from './enemy-separation';
import { EnemySteering } from './enemy-steering';
import type { EnemyTarget } from './enemy-target.interface';
import type { EnemyType } from './enemy-type.interface';

export interface EnemyOptions {
    readonly isElite?: boolean;
    readonly healthMultiplier?: number;
    readonly projectileSpeedMultiplier?: number;
    /** Whether the walls of the moment let the enemy through. */
    readonly canMove?: (from: Position, to: Position, bodyRadius: number) => boolean;
    /** Called when the enemy enters combat. */
    readonly onCombatStarted?: () => void;
    /** Called when its charge ends on the player or on an obstacle. */
    readonly onChargeImpact?: () => void;
}

export function getEnemyScale(isElite: boolean) {
    return isElite ? enemyConfig.elite.scale : 1;
}

export class Enemy extends Character implements EnemyBrainBody {
    readonly hitRadius: number;
    readonly isElite: boolean;
    /** Lasting factors: 1 is normal, 0 stops it. The rate drives the announcements, the rests and the cooldowns. The cold comes on top of them. */
    speedMultiplier = 1;
    rateMultiplier = 1;
    /** Its place around the player, given by the enemy system while it fights. */
    surroundAngle: number | null = null;
    /** World units per second. */
    readonly speed: number;
    private readonly status = new StatusEffects();
    private readonly steering: EnemySteering;
    private readonly attack: EnemyAttack;
    private readonly brain: EnemyBrain;

    constructor(
        private readonly enemyBody: EnemyBody,
        private readonly enemyType: EnemyType,
        projectiles: ProjectileSystem,
        private readonly options: EnemyOptions = {},
    ) {
        const { isElite = false, healthMultiplier = 1, projectileSpeedMultiplier = 1 } = options;
        const { elite } = enemyConfig;
        const stats = {
            ...enemyType.stats,
            health: Math.round(enemyType.stats.health * healthMultiplier * (isElite ? elite.health : 1)),
            damage: enemyType.stats.damage + (isElite ? elite.damage : 0),
            projectileSpeed: enemyType.stats.projectileSpeed * projectileSpeedMultiplier,
        };
        const hitRadius = enemyType.hitRadius * getEnemyScale(isElite);
        super(enemyBody, () => stats, projectiles, { faction: 'enemy', hitRadius, projectileStyle: enemyType.name });
        this.isElite = isElite;
        this.hitRadius = hitRadius;
        this.speed = stats.speed * 30;
        this.rotation = Random.randomNumber(`rotY--${this.position.y}--${this.name}--${this.position.x}`) / 100 * Math.PI * 2;

        const behavior = enemyBehaviors[enemyType.behavior];
        this.steering = new EnemySteering(this, this.position, Random.randomBool(`${this.name}-avoidance`, 0.5),
            (from, to) => options.canMove?.(from, to, hitRadius) ?? true);
        this.attack = new EnemyAttack(enemyType, behavior, this.steering, {
            damage: stats.damage,
            fire: direction => this.fire(direction),
            onChargeImpact: options.onChargeImpact,
        });
        this.brain = new EnemyBrain(this, enemyType, behavior, this.steering, this.attack);
    }

    get type() {
        return this.enemyType.name;
    }

    get combatState() {
        return this.brain.state;
    }

    /** In combat, an enemy stays alive even when its chunk is unloaded. */
    get isFighting() {
        return this.combatState === 'alert' || this.combatState === 'engage';
    }

    hasLineOfSight(target: Position, range: number) {
        return this.enemyBody.hasLineOfSight(target, range);
    }

    recover() {
        this.heal(this.maxHealth);
        this.enemyBody.showRecovery();
    }

    onCombatStarted() {
        this.options.onCombatStarted?.();
    }

    /** Called by an ally that has just entered combat. */
    joinCombat() {
        this.brain.provoke();
    }

    get isPoisoned() {
        return this.status.isPoisoned;
    }

    applyStatus(charges: Partial<StatusCharges>) {
        if (!this.isDead) {
            this.status.apply(charges);
        }
    }

    override takeDamage(damage: number, isOverTime = false) {
        super.takeDamage(damage, isOverTime);
        this.brain.provoke();
    }

    override checkDamageCollisions(projectile: Projectile): boolean {
        const hasHit = super.checkDamageCollisions(projectile);
        if (hasHit && projectile.effects) {
            // Even on a lethal hit: the poison that comes with it still spreads.
            this.status.apply(projectile.effects);
        }
        return hasHit;
    }

    update(target: EnemyTarget, push: SeparationPush, deltaTime: number) {
        if (this.isDead || this.isDisposed) {
            return;
        }
        const elapsed = Math.min(deltaTime, enemyConfig.maxFrameTime);
        const statusDamage = this.status.update(elapsed);
        if (statusDamage > 0) {
            this.takeDamage(statusDamage, true);
            if (this.isDead) {
                return;
            }
        }
        const { speedMultiplier } = this.status;
        this.steering.push = push;
        this.brain.update(target, this.surroundAngle, {
            elapsed,
            movement: elapsed * this.speedMultiplier * speedMultiplier,
            attack: elapsed * this.rateMultiplier * speedMultiplier,
        });
        this.enemyBody.present({ ...this.brain.present(), status: this.status.mainKind });
    }

    getDebugState(): DebugEnemy {
        const { spawnPosition } = this.brain;
        return {
            id: this.name,
            type: this.type,
            isElite: this.isElite,
            state: this.combatState,
            attackPhase: this.attack.phase,
            health: this.health,
            maxHealth: this.maxHealth,
            x: this.position.x,
            y: this.position.z,
            spawnX: spawnPosition.x,
            spawnY: spawnPosition.z,
            effects: this.status.getState(),
        };
    }
}
