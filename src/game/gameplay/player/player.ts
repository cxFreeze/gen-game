import { Character } from '../characters/character';
import type { PlayerBody } from '../characters/character-body.interface';
import { getDirectionRotation } from '../characters/character-direction';
import type { ProjectileSystem } from '../projectiles/projectile-system';
import type { DebugPlayer } from '../ui/ui-snapshot.interface';
import { MathUtils } from '../../math/math';
import { worldConfig } from '../world/world-config';
import { getArcAim, turnToward } from './fire-arc';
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

export class Player extends Character {
    private readonly roll = new Roll();
    private readonly shield = new Shield();
    private hasMoved = false;
    private isPassing = false;
    private aimDirection = 0;
    /** Milliseconds of invulnerability left after a hit. */
    private hitProtection = 0;
    /** Debug protection against any damage. */
    isInvincible = false;

    constructor(
        private readonly playerBody: PlayerBody,
        projectiles: ProjectileSystem,
        private readonly statSheet = new PlayerStatSheet(),
    ) {
        super(playerBody, () => statSheet.current, projectiles, { faction: 'player', hitRadius: playerConfig.hitRadius, projectileStyle: 'player' });
    }

    private get stats() {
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

        const movementSpeed = this.stats.speed * 30;
        const movement = getPlayerMovement(commands, movementSpeed, deltaTime);
        const movementDirection = movement && getDirectionRotation(movement.direction);
        if (commands.rollPressed && this.roll.start(movementDirection ?? this.rotation)) {
            this.rotation = this.roll.direction;
            this.setPassingThroughEnemies(true);
        }
        const isRolling = this.roll.isActive;
        const rollDistance = this.roll.update(deltaTime, this.stats.rollCooldown);
        if (isRolling) {
            this.moveInRoll(rollDistance);
        }
        else if (movement && movementDirection !== null) {
            this.moveBy(movement.x, movement.z);
            this.rotation = turnToward(this.rotation, movementDirection, playerConfig.movingTurnSpeed * deltaTime / 1000);
        }
        else {
            this.rotation = turnToward(this.rotation, this.aimDirection, playerConfig.idleTurnSpeed * deltaTime / 1000);
        }
        // A roll or a teleport can end inside an enemy: blocking the player again right away would trap it there.
        if (this.isPassing && !this.roll.isActive && !this.playerBody.isOverlappingEnemy()) {
            this.setPassingThroughEnemies(false);
        }
        this.hasMoved ||= isRolling || movement !== null;

        const aim = this.getAim();
        const hasFired = commands.isFiring && !isRolling && aim.isInArc && this.tryFire(this.aimDirection);
        this.playerBody.present({
            hasMoved: this.hasMoved,
            isMoving: movement !== null,
            movementSpeed,
            isRolling,
            rollDuration: playerConfig.roll.duration / 1000,
            rifleDirection: aim.direction,
            aimDirection: this.aimDirection,
            isAimInArc: aim.isInArc,
            range: this.stats.range,
            isFiring: commands.isFiring,
            hasFired,
            hitProtection: this.hitProtection,
        });
    }

    private getAim() {
        return getArcAim(this.rotation, this.aimDirection, this.stats.fireArc);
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
            canFire: !this.isDead && !this.roll.isActive && this.getAim().isInArc,
            roll: { isRolling: this.roll.isActive, cooldownRemaining: this.roll.cooldownRemaining },
            shield: { points: this.shield.points, capacity: this.stats.shieldCapacity },
        };
    }
}
