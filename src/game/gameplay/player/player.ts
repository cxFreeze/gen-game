import { Character } from '../characters/character';
import type { PlayerBody } from '../characters/character-body.interface';
import type { ProjectileSystem } from '../projectiles/projectile-system';
import { MathUtils } from '../../math/math';
import { worldConfig } from '../world/world-config';
import { getPlayerMovement, type MovementInput } from './player-movement';
import { playerConfig } from './player-config';

export interface PlayerCommands extends MovementInput {
    readonly aimDirection: number;
    readonly isFiring: boolean;
    /** True for a single update per key press. */
    readonly rollPressed: boolean;
    /** True for a single update per key press. */
    readonly interactPressed: boolean;
}

export class Player extends Character {
    private hasMoved = false;
    private hasTeleported = false;
    isInvincible = false;

    constructor(private readonly playerBody: PlayerBody, projectiles: ProjectileSystem) {
        super(playerBody, playerConfig.stats, projectiles);
    }

    update(commands: PlayerCommands, deltaTime: number) {
        if (this.isDisposed) {
            return { isMoving: false };
        }
        const movement = !this.isDead ? getPlayerMovement(commands, playerConfig.moveSpeed, deltaTime) : null;
        if (movement) {
            this.hasMoved = true;
            this.move(movement.x, movement.z, movement.direction);
        }
        if (commands.isFiring) {
            this.tryFire(MathUtils.normalizeAngle(commands.aimDirection));
        }
        const hasTeleported = this.hasTeleported;
        this.hasTeleported = false;
        this.playerBody.present({
            hasMoved: this.hasMoved,
            isMoving: movement !== null,
            movementSpeed: playerConfig.moveSpeed,
            aimDirection: commands.aimDirection,
            isFiring: commands.isFiring && !this.isDead,
        });
        // The camera follows the player on moving frames only, so a teleport counts as one.
        return { isMoving: movement !== null || hasTeleported };
    }

    override takeDamage(damage: number) {
        if (!this.isInvincible) {
            super.takeDamage(damage);
        }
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
        this.hasMoved = true;
        this.hasTeleported = true;
    }
}
