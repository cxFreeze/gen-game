import { Character } from '../characters/character';
import type { PlayerBody, RifleAccessory } from '../characters/character-body.interface';
import { getDirectionRotation } from '../characters/character-direction';
import type { ProjectileSystem } from '../projectiles/projectile-system';
import type { ProjectileStyle } from '../projectiles/projectile-trajectory';
import type { DebugPlayer } from '../ui/ui-snapshot.interface';
import { MathUtils } from '../../math/math';
import { Random, type RandomSource } from '../../math/random';
import { bossConfig } from '../enemies/boss/boss-config';
import type { Arena } from '../world/arena';
import { worldConfig } from '../world/world-config';
import { getPlayerMovement, type MovementInput } from './player-movement';
import { playerConfig } from './player-config';
import { PlayerStatSheet } from './player-stats';
import type { StatModifier } from './player-stats.interface';
import { Roll } from './roll';
import { Shield } from './shield';

export interface PlayerCommands extends MovementInput {
    readonly aimDirection: number;
    readonly isFiring: boolean;
    /** True for a single update per key press. */
    readonly rollPressed: boolean;
    /** True for a single update per key press. */
    readonly interactPressed: boolean;
}

/** Farthest that an obstacle may push the player past its limit, along the wall of an arena. */
const wallTolerance = 0.5;

export class Player extends Character {
    private readonly roll = new Roll();
    private readonly shield = new Shield();
    private hasMoved = false;
    private isPassing = false;
    private aimDirection = 0;
    /** Milliseconds left of the aiming stance, in which the torso and the rifle face the aim. */
    private aimHold = 0;
    /** The aim is too far behind the movement for the torso alone. */
    private isWalkingBackward = false;
    /** Milliseconds of invulnerability left after a hit. */
    private hitProtection = 0;
    private projectileCount = 0;
    /** Debug protection against any damage. */
    isInvincible = false;
    /** While set, the player cannot walk nor roll out of it. */
    arena: Arena | null = null;
    /** Shown on the rifle. */
    rifleAccessories: readonly RifleAccessory[] = [];
    /** Called at each hit taken, even when the shield absorbs it. */
    onHit: (() => void) | null = null;

    constructor(
        private readonly playerBody: PlayerBody,
        projectiles: ProjectileSystem,
        private readonly statSheet = new PlayerStatSheet(),
        private readonly random: RandomSource = Random.createSource('player-shots'),
    ) {
        super(playerBody, () => statSheet.current, projectiles, { faction: 'player', hitRadius: playerConfig.hitRadius, projectileStyle: 'player' });
    }

    get stats() {
        return this.statSheet.current;
    }

    /** Protected by a roll or by a recent hit. */
    get isInvulnerable() {
        return this.roll.isInvulnerable || this.hitProtection > 0;
    }

    /** During a roll or after a teleport, until clear of every enemy. */
    get isPassingThroughEnemies() {
        return this.isPassing;
    }

    get shieldPoints() {
        return this.shield.points;
    }

    /** From 0, during a roll, to 1 when the next one is ready. */
    get rollCharge() {
        return this.roll.charge;
    }

    /** Replaces every upgrade and item effect. */
    setStatModifiers(modifiers: readonly StatModifier[]) {
        this.statSheet.setModifiers(modifiers);
    }

    addTemporaryShield(points: number) {
        this.shield.addTemporaryPoints(points);
    }

    update(commands: PlayerCommands, deltaTime: number) {
        if (this.isDisposed) {
            return;
        }
        this.aimDirection = MathUtils.normalizeAngle(commands.aimDirection);
        this.hitProtection = Math.max(0, this.hitProtection - deltaTime);
        this.shield.update(deltaTime, this.stats.shieldCapacity);

        // The stance lasts a moment after the trigger, so that the player does not swing between two shots.
        this.aimHold = commands.isFiring ? playerConfig.aimHold : Math.max(0, this.aimHold - deltaTime);
        const isAiming = this.aimHold > 0;
        // The speed only depends on the trigger: it comes back the moment it is released.
        const movementSpeed = this.stats.speed * 30 * (commands.isFiring ? this.stats.firingSpeed : 1);
        const movement = getPlayerMovement(commands, movementSpeed, deltaTime);
        const movementDirection = movement && getDirectionRotation(movement.direction);
        if (commands.rollPressed && this.roll.start(movementDirection ?? this.rotation)) {
            this.rotation = this.roll.direction;
            this.isWalkingBackward = false;
            this.setPassingThroughEnemies(true);
        }
        const isRolling = this.roll.isActive;
        const rollDistance = this.roll.update(deltaTime, this.stats.rollCooldown);
        if (isRolling) {
            this.moveInRoll(rollDistance);
        }
        else {
            if (movement) {
                this.moveBy(movement.x, movement.z);
            }
            this.turnBody(movementDirection, isAiming, deltaTime / 1000);
        }
        // A roll or a teleport can end inside an enemy: blocking the player again right away would trap it there.
        if (this.isPassing && !this.roll.isActive && !this.playerBody.isOverlappingEnemy()) {
            this.setPassingThroughEnemies(false);
        }
        this.hasMoved ||= isRolling || movement !== null;

        const hasFired = commands.isFiring && !isRolling && this.tryFire(this.aimDirection);
        this.playerBody.present({
            hasMoved: this.hasMoved,
            movementDirection: isRolling ? null : movementDirection,
            movementSpeed,
            isRolling,
            rollDuration: playerConfig.roll.duration / 1000,
            aimDirection: this.aimDirection,
            isAiming: isAiming && !isRolling,
            range: this.stats.range,
            isFiring: commands.isFiring,
            hasFired,
            hitProtection: this.hitProtection,
            rifleAccessories: this.rifleAccessories,
        });
    }

    /** A walking body stays on the axis of its movement, and a still one faces the aim. */
    private turnBody(movementDirection: number | null, isAiming: boolean, deltaSeconds: number) {
        if (movementDirection !== null && !isAiming) {
            this.isWalkingBackward = false;
            this.rotation = MathUtils.turnToward(this.rotation, movementDirection, playerConfig.movingTurnSpeed * deltaSeconds);
            return;
        }
        let bodyDirection = this.aimDirection;
        if (movementDirection === null) {
            this.isWalkingBackward = false;
        }
        else {
            const { start, end } = playerConfig.backwardWalk;
            const angle = Math.abs(MathUtils.angleDifference(movementDirection, this.aimDirection));
            this.isWalkingBackward = angle > (this.isWalkingBackward ? end : start);
            bodyDirection = this.isWalkingBackward ? movementDirection + Math.PI : movementDirection;
        }
        // The body turns round on the side of the aim, even when it is the longer way: the torso cannot follow the aim
        // while the body turns its back on it.
        const angle = MathUtils.angleDifference(this.aimDirection, this.rotation);
        const targetAngle = MathUtils.angleDifference(this.aimDirection, bodyDirection);
        const maxTurn = playerConfig.aimTurnSpeed * deltaSeconds;
        const turn = Math.max(-maxTurn, Math.min(maxTurn, targetAngle - angle));
        this.rotation = MathUtils.normalizeAngle(this.rotation + turn);
    }

    /** Slides along the wall of the arena. A player already outside, after a debug teleport, is free. */
    override moveBy(x: number, z: number) {
        const { arena, position } = this;
        const { playerMargin } = bossConfig.arena;
        if (!arena?.contains({ x: position.x, y: position.z })) {
            super.moveBy(x, z);
            return;
        }
        const target = arena.clamp({ x: position.x + x, y: position.z + z }, playerMargin);
        // Obstacles can also push the player aside.
        super.moveBy(target.x - position.x, target.y - position.z, next => arena.contains({ x: next.x, y: next.z }, playerMargin - wallTolerance));
    }

    /** A shot, which sometimes leaves a second time at once, a little to the side. */
    protected override fire(direction: number) {
        const { doubleShotChance } = this.stats;
        this.launchShot(direction);
        if (doubleShotChance > 0 && this.random() < doubleShotChance) {
            this.launchShot(direction + playerConfig.shot.doubleShotAngle);
        }
    }

    /** Every projectile of the shot, spread like a fan around the direction. */
    private launchShot(direction: number) {
        const { projectileCount, criticalChance, damage, piercing, ricochets, explosionDamage, homing, burn, poison, frost } = this.stats;
        const { spread, damageRatios, criticalDamage } = playerConfig.shot;
        const effects = { piercing, ricochets, explosionDamage, homing, burn, poison, frost };
        const styles = this.getProjectileStyles();
        for (let index = 0; index < projectileCount; index++) {
            const isCritical = criticalChance > 0 && this.random() < criticalChance;
            this.launchProjectile(direction + (index - (projectileCount - 1) / 2) * spread, {
                damage: damage * damageRatios[projectileCount - 1] * (isCritical ? criticalDamage : 1),
                // With several elements, the projectiles show each one in turn.
                style: styles[this.projectileCount++ % styles.length],
                effects,
            });
        }
    }

    private getProjectileStyles(): ProjectileStyle[] {
        const { burn, poison, frost } = this.stats;
        const styles: ProjectileStyle[] = [];
        if (burn > 0) {
            styles.push('fire');
        }
        if (poison > 0) {
            styles.push('poison');
        }
        if (frost > 0) {
            styles.push('ice');
        }
        return styles.length > 0 ? styles : ['player'];
    }

    /** Moves along the locked direction, and ends the roll against an obstacle. */
    private moveInRoll(distance: number) {
        const directionX = Math.sin(this.roll.direction);
        const directionZ = Math.cos(this.roll.direction);
        const { x, z } = this.position;
        this.moveBy(directionX * distance, directionZ * distance);
        const progress = (this.position.x - x) * directionX + (this.position.z - z) * directionZ;
        if (progress < distance * (1 - playerConfig.roll.maxBlockedRatio)) {
            this.roll.stop(this.stats.rollCooldown);
        }
    }

    /** For a player caught under an enemy: nothing blocks it until it is out. */
    passThroughEnemies() {
        this.setPassingThroughEnemies(true);
    }

    private setPassingThroughEnemies(isPassing: boolean) {
        this.isPassing = isPassing;
        this.playerBody.setPassingThroughEnemies(isPassing);
    }

    protected override get canBeHit() {
        return super.canBeHit && !this.isInvincible && !this.isInvulnerable;
    }

    override takeDamage(damage: number) {
        if (!this.canBeHit || !(damage > 0)) {
            return;
        }
        this.hitProtection = playerConfig.hitProtection;
        this.onHit?.();
        super.takeDamage(this.shield.absorb(damage));
    }

    /** Debug move to a ground position, ignoring obstacles but not the world bounds. */
    teleport(x: number, z: number) {
        if (this.isDead || this.isDisposed || !Number.isFinite(x) || !Number.isFinite(z)) {
            return;
        }
        const maxX = worldConfig.safeDrawWorldSize.length / 2 - 1;
        const maxZ = worldConfig.safeDrawWorldSize.height / 2 - 1;
        this.playerBody.setPosition({
            x: Math.max(-maxX, Math.min(maxX, x)),
            y: this.position.y,
            z: Math.max(-maxZ, Math.min(maxZ, z)),
        });
        this.setPassingThroughEnemies(true);
        this.hasMoved = true;
    }

    getDebugState(): DebugPlayer {
        return {
            x: this.position.x,
            y: this.position.z,
            health: this.health,
            maxHealth: this.maxHealth,
            isInvincible: this.isInvincible,
            isInvulnerable: this.isInvulnerable,
            bodyDirection: MathUtils.normalizeAngle(this.rotation),
            aimDirection: this.aimDirection,
            canFire: !this.isDead && !this.roll.isActive,
            roll: { isRolling: this.roll.isActive, cooldownRemaining: this.roll.cooldownRemaining },
            shield: { points: this.shield.points, capacity: this.stats.shieldCapacity },
        };
    }
}
