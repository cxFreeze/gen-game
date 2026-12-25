import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { BehaviorSubject } from 'rxjs';
import type { PlayerBody, PlayerPresentation } from '../../gameplay/characters/character-body.interface';
import { MathUtils } from '../../math/math';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager } from '../assets/assets';
import type { GamePresentation } from '../game-presentation';
import { LightingManager } from '../lighting/lighting';
import { CharacterView, enemyCollisionGroup, playerCollisionGroup } from './character-view';
import { HitFlashPlugin } from './hit-flash-plugin';
import { PlayerRig } from './player-rig';

const everyCollisionGroup = -1;
/** Discreet: it only helps to line up a shot. */
const aimLook = { color: Color3.Black(), opacity: 0.3, diameter: 1.2 };
/** World units per second at which the running animation plays at its own speed. */
const runningSpeed = 90;
/**
 * Angle between the body and the movement beyond which the player runs backward, and below which it runs
 * forward again. The body only crosses them while it turns round.
 */
const backwardAngle = { start: 100 * Math.PI / 180, end: 80 * Math.PI / 180 };
/** Milliseconds between two changes of visibility after a hit. */
const blinkInterval = 70;
/** Added to the animation blending on each frame. The roll is too short for the slow blending of the other animations. */
const blendingSpeed = 0.06;
const rollBlendingSpeed = 0.35;
/** Off-white: the default purple is the color of the enemies. */
const deathCloudColor = new Color3(0.97, 0.95, 0.88);

export class PlayerView extends CharacterView implements PlayerBody {
    private readonly asset;
    private readonly rig;
    private readonly aimLine;
    private readonly aimMaterial;
    private readonly moved = new BehaviorSubject(false);
    private currentAnimation: AnimationGroup | undefined;
    private isRunningBackward = false;
    private isShown = true;
    protected override deathColor = deathCloudColor;
    readonly playerMoved$ = this.moved.asObservable();

    constructor(position: Position, presentation: GamePresentation) {
        const asset = AssetManager.getWorldAsset('player');
        const mesh = asset.mesh.clone('player');
        const scale = asset.scale;
        mesh.isVisible = true;
        // glTF nodes come with a quaternion, which would take over the rotation set by gameplay.
        mesh.rotationQuaternion = null;
        mesh.position = new Vector3(position.x, -asset.sizeY * scale / 2, position.z);
        mesh.scaling = new Vector3(scale, scale, scale);
        mesh.receiveShadows = true;
        mesh.checkCollisions = true;
        mesh.collisionGroup = playerCollisionGroup;
        mesh.ellipsoid = new Vector3(3, 10, 3);
        mesh.ellipsoidOffset = new Vector3(0, 5, 0);
        HitFlashPlugin.enable(mesh);
        const { shadowGenerator } = LightingManager.getInstance();
        shadowGenerator.addShadowCaster(mesh);
        super(mesh, presentation);
        this.asset = asset;

        const rifle = AssetManager.getWeaponAsset('rifle').mesh.clone('player-rifle', null, true);
        rifle.receiveShadows = true;
        shadowGenerator.addShadowCaster(rifle);
        this.rig = new PlayerRig(mesh, rifle);

        this.aimMaterial = new StandardMaterial('aimMat', GameRuntime.scene);
        this.aimMaterial.emissiveColor = aimLook.color;
        this.aimMaterial.diffuseColor = aimLook.color;
        this.aimMaterial.disableLighting = true;
        this.aimMaterial.alpha = aimLook.opacity;
        // One unit long and wide: its scaling gives its size.
        this.aimLine = MeshBuilder.CreateCylinder('noproj-aimLine', { height: 1, diameter: 1, tessellation: 8 }, GameRuntime.scene);
        this.aimLine.material = this.aimMaterial;
        this.aimLine.isPickable = false;
        this.aimLine.isVisible = false;
        this.aimLine.rotation.x = Math.PI / 2;
    }

    setPassingThroughEnemies(isPassing: boolean) {
        this.mesh.collisionMask = isPassing ? everyCollisionGroup & ~enemyCollisionGroup : everyCollisionGroup;
    }

    isOverlappingEnemy() {
        return this.presentation.isTouchingEnemy(this.position, this.mesh.ellipsoid.x);
    }

    /** Projectiles leave from the end of the rifle. */
    override getShotOrigin(direction: number) {
        return this.rig.getMuzzlePosition(direction);
    }

    /** Shows or hides the player, for debugging, and returns whether it is shown. */
    toggleVisibility() {
        this.isShown = !this.isShown;
        this.mesh.isVisible = this.isShown;
        return this.isShown;
    }

    present(state: PlayerPresentation) {
        if (state.hasMoved && !this.moved.value) {
            this.moved.next(true);
        }
        this.playAnimation(state);
        this.rig.update(state);
        this.presentAimLine(state);
        const isBlinkedOut = Math.floor(state.hitProtection / blinkInterval) % 2 === 1;
        this.mesh.isVisible = this.isShown && !isBlinkedOut;
    }

    private playAnimation(state: PlayerPresentation) {
        const { Idle, Running, Roll } = this.asset.animations;
        const isMoving = state.movementDirection !== null;
        const next = state.isRolling ? Roll : isMoving ? Running : Idle;
        if (!next) {
            return;
        }
        if (next !== this.currentAnimation) {
            this.currentAnimation?.stop().reset();
            this.currentAnimation = next;
            next.blendingSpeed = state.isRolling ? rollBlendingSpeed : blendingSpeed;
            if (state.isRolling) {
                next.start(false, next.getLength() / state.rollDuration);
            }
            else {
                next.start(true);
            }
        }
        if (next === Running) {
            // The speed changes while running: slower when aiming, and reversed when the body faces away from the movement.
            next.speedRatio = state.movementSpeed / runningSpeed * (this.isMovingBackward(state.movementDirection) ? -1 : 1);
        }
    }

    private isMovingBackward(movementDirection: number | null) {
        if (movementDirection !== null) {
            const angle = Math.abs(MathUtils.angleDifference(this.mesh.rotation.y, movementDirection));
            this.isRunningBackward = angle > (this.isRunningBackward ? backwardAngle.end : backwardAngle.start);
        }
        return this.isRunningBackward;
    }

    private presentAimLine(state: PlayerPresentation) {
        this.aimLine.isVisible = state.isFiring && !state.isRolling;
        if (!this.aimLine.isVisible) {
            return;
        }
        const direction = state.aimDirection;
        const length = state.range;
        const muzzle = this.rig.getMuzzlePosition(direction);
        this.aimLine.scaling.set(aimLook.diameter, length, aimLook.diameter);
        this.aimLine.position.set(muzzle.x + Math.sin(direction) * length / 2, muzzle.y, muzzle.z + Math.cos(direction) * length / 2);
        this.aimLine.rotation.y = direction;
    }

    protected override showHealthBar() {
        // Player health is presented by the HUD, without a floating bar.
    }

    override showDeath() {
        if (this.isDisposed) {
            return;
        }
        this.mesh.isVisible = this.isShown;
        this.aimLine.isVisible = false;
        this.currentAnimation?.stop();
        super.showDeath();
    }

    override dispose() {
        if (this.isDisposed) {
            return;
        }
        this.moved.complete();
        this.rig.dispose();
        this.aimLine.dispose();
        this.aimMaterial.dispose();
        super.dispose();
    }
}
