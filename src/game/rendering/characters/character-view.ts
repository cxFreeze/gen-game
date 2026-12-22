import { Ray } from '@babylonjs/core/Culling/ray.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { CharacterBody } from '../../gameplay/characters/character-body.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import type { GamePresentation } from '../game-presentation';
import { CharacterDamageEffect } from './character-damage-effect';
import { CharacterDeathEffect } from './character-death-effect';
import { CharacterHealthBar } from './character-health-bar';

/**
 * Collision groups of the characters. The scenery is in every group.
 * A rolling player ignores the enemies; enemies ignore every character, since gameplay keeps them apart.
 */
export const enemyCollisionGroup = 2;
export const playerCollisionGroup = 4;

export class CharacterView implements CharacterBody {
    protected isDisposed = false;
    private deathEffect: CharacterDeathEffect | undefined;
    private healthBar: CharacterHealthBar | undefined;
    private readonly damageEffect;
    private readonly displacement = Vector3.Zero();
    private readonly sightRay = new Ray(Vector3.Zero(), Vector3.Zero());
    private readonly isSightObstacle = (candidate: AbstractMesh) => candidate !== this.mesh && !candidate.name.includes('projectile') && candidate.isPickable;

    /** The mesh moves, collides and is hit; the visual, by default the same mesh, shows the damage. */
    constructor(readonly mesh: AbstractMesh, protected readonly presentation: GamePresentation, visual = mesh) {
        this.damageEffect = new CharacterDamageEffect(visual);
    }

    get name() {
        return this.mesh.name;
    }

    get position() {
        return this.mesh.position;
    }

    get rotation() {
        return this.mesh.rotation.y;
    }

    set rotation(value: number) {
        this.mesh.rotation.y = value;
    }

    translate(x: number, z: number) {
        this.displacement.set(x, 0, z);
        this.mesh.computeWorldMatrix(true);
        this.mesh.moveWithCollisions(this.displacement);
    }

    setPosition(position: Position) {
        this.mesh.position.set(position.x, position.y, position.z);
        this.mesh.computeWorldMatrix(true);
    }

    /** Where a projectile of this radius appears when the character fires. */
    getShotOrigin(direction: number, radius: number): Position {
        const { x, z } = this.mesh.position;
        return { x: x + radius * Math.sin(direction), y: radius, z: z + radius * Math.cos(direction) };
    }

    hasLineOfSight(target: Position, range: number) {
        this.sightRay.origin.set(this.mesh.position.x, 3, this.mesh.position.z);
        this.sightRay.direction.set(target.x - this.mesh.position.x, 0, target.z - this.mesh.position.z).normalize();
        this.sightRay.length = range;
        const hit = GameRuntime.scene.pickWithRay(this.sightRay, this.isSightObstacle);
        return !!(hit?.hit && hit.pickedMesh?.name === 'player');
    }

    showDamage(previousHealth: number, currentHealth: number, maxHealth: number) {
        if (this.isDisposed || this.deathEffect || currentHealth >= previousHealth) {
            return;
        }
        this.damageEffect.play();
        this.showHealthBar(previousHealth, currentHealth, maxHealth);
    }

    protected showHealthBar(previousHealth: number, currentHealth: number, maxHealth: number) {
        this.healthBar ??= new CharacterHealthBar(this.mesh, () => this.healthBar = undefined);
        this.healthBar.show(previousHealth, currentHealth, maxHealth);
    }

    showDeath() {
        if (this.isDisposed || this.deathEffect) {
            return;
        }
        this.healthBar?.dispose();
        for (const mesh of [this.mesh, ...this.mesh.getChildMeshes()]) {
            mesh.checkCollisions = false;
            mesh.isPickable = false;
        }
        this.deathEffect = new CharacterDeathEffect(this.mesh, () => this.dispose());
    }

    dispose() {
        if (this.isDisposed) {
            return;
        }
        this.isDisposed = true;
        this.damageEffect.dispose();
        this.healthBar?.dispose();
        this.deathEffect?.dispose();
        this.deathEffect = undefined;
        this.mesh.dispose();
        this.presentation.removeCharacter(this.name);
    }
}
