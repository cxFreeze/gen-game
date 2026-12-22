import type { Position } from '../../math/position';
import type { Faction } from '../combat/faction.interface';
import { hasHitTarget } from '../combat/hit-test';
import type { Projectile } from '../projectiles/projectile';
import type { ProjectileSystem } from '../projectiles/projectile-system';
import type { ProjectileEffects, ProjectileStyle } from '../projectiles/projectile-trajectory';
import { isInWorldBounds } from '../world/world-bounds';
import { worldConfig } from '../world/world-config';
import type { CharacterBody } from './character-body.interface';
import { CharacterState } from './character-state';
import type { CharacterStats } from './character-stats.interface';

/** Radius of a projectile dealing 1 damage; it grows with the cube root of the damage. */
const projectileBaseRadius = 1.25;

export interface CharacterIdentity {
    readonly faction: Faction;
    /** Radius of the circle that projectiles must touch, in world units. */
    readonly hitRadius: number;
    readonly projectileStyle: ProjectileStyle;
}

/** What sets a shot apart from the ordinary one of its shooter. */
interface ShotOptions {
    readonly damage?: number;
    readonly style?: ProjectileStyle;
    readonly effects?: ProjectileEffects;
    /** World units per second. */
    readonly speed?: number;
    readonly range?: number;
    readonly radius?: number;
    readonly ignoresObstacles?: boolean;
}

export class Character {
    private readonly state;
    private hasDisposed = false;

    constructor(
        private readonly body: CharacterBody,
        private readonly getStats: () => CharacterStats,
        private readonly projectiles: ProjectileSystem,
        private readonly identity: CharacterIdentity,
    ) {
        this.state = new CharacterState(getStats);
    }

    dispose() {
        if (!this.hasDisposed) {
            this.hasDisposed = true;
            this.body.dispose();
        }
    }

    private tryMove(x: number, z: number, isPositionValid?: (position: Position) => boolean) {
        const oldPosition = { x: this.body.position.x, y: this.body.position.y, z: this.body.position.z };
        this.body.translate(x, z);
        if (this.body.position.y !== oldPosition.y
            || !isInWorldBounds(this.body.position.x, this.body.position.z, worldConfig.safeDrawWorldSize)
            || (isPositionValid && !isPositionValid(this.body.position))) {
            this.body.setPosition(oldPosition);
        }
    }

    moveBy(x: number, z: number, isPositionValid?: (position: Position) => boolean) {
        if (this.state.isDead || this.hasDisposed) {
            return;
        }
        const oldX = this.body.position.x;
        const oldZ = this.body.position.z;
        this.tryMove(x, z, isPositionValid);
        if (this.body.position.x === oldX && this.body.position.z === oldZ && x !== 0 && z !== 0) {
            this.tryMove(x, 0, isPositionValid);
            if (this.body.position.x === oldX) {
                this.tryMove(0, z, isPositionValid);
            }
        }
    }

    takeDamage(damage: number, isOverTime = false) {
        if (this.hasDisposed || this.state.isDead) {
            return;
        }
        const previousHealth = this.state.health;
        this.state.takeDamage(damage);
        if (this.state.health < previousHealth) {
            this.body.showDamage(previousHealth, this.state.health, this.state.maxHealth, isOverTime);
        }
        if (this.state.isDead) {
            this.die();
        }
    }

    get name() {
        return this.body.name;
    }

    get position() {
        return this.body.position;
    }

    get rotation() {
        return this.body.rotation;
    }

    set rotation(value: number) {
        this.body.rotation = value;
    }

    get isDead() {
        return this.state.isDead;
    }

    get isDisposed() {
        return this.hasDisposed;
    }

    get health() {
        return this.state.health;
    }

    get maxHealth() {
        return this.state.maxHealth;
    }

    heal(health: number) {
        if (!this.hasDisposed) {
            this.state.heal(health);
        }
    }

    tryFire(direction = this.body.rotation, canFire = true): boolean {
        if (this.hasDisposed || !this.state.canFire(this.projectiles.getTime(), canFire)) {
            return false;
        }
        this.fire(direction);
        return true;
    }

    /** Shoots, whatever the cooldown. */
    protected fire(direction: number) {
        this.launchProjectile(direction);
    }

    protected launchProjectile(direction: number, options: ShotOptions = {}) {
        const stats = this.getStats();
        const { damage = stats.damage, style = this.identity.projectileStyle, effects, range = stats.range, ignoresObstacles } = options;
        const { speed = stats.projectileSpeed * 30, radius = projectileBaseRadius * Math.cbrt(damage) } = options;
        const { x, y, z } = this.body.position;
        this.projectiles.createProjectile({
            faction: this.identity.faction,
            style,
            shooterPosition: { x, y, z },
            direction,
            speed: speed / 30,
            damage,
            range,
            radius,
            ignoresObstacles,
            effects,
        }, this.body.name);
    }

    /** Projectiles fly through a character that cannot be hit. */
    protected get canBeHit() {
        return !this.hasDisposed && !this.state.isDead;
    }

    checkDamageCollisions(projectile: Projectile): boolean {
        if (!this.canBeHit || projectile.faction === this.identity.faction || projectile.hitTargets.has(this)
            || !hasHitTarget(projectile.previousPosition, projectile.position, projectile.radius, this.body.position, this.identity.hitRadius)) {
            return false;
        }
        projectile.hitTargets.add(this);
        this.takeDamage(projectile.damage);
        return true;
    }

    die() {
        this.state.die();
        if (!this.hasDisposed) {
            this.hasDisposed = true;
            this.body.showDeath();
        }
    }
}
