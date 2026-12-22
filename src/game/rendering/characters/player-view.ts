import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { BehaviorSubject } from 'rxjs';
import type { PlayerBody, PlayerPresentation } from '../../gameplay/characters/character-body.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager } from '../assets/assets';
import type { GamePresentation } from '../game-presentation';
import { LightingManager } from '../lighting/lighting';
import { CharacterView, enemyCollisionGroup, playerCollisionGroup } from './character-view';
import { HitFlashPlugin } from './hit-flash-plugin';
import { PlayerRig } from './player-rig';

const everyCollisionGroup = -1;
const aimLineDiameter = 2.6;
const aimColor = new Color3(1, 0, 0);
/** The aim is outside the firing arc: the line stays at the limit, short and gray. */
const blockedAimColor = new Color3(0.5, 0.5, 0.5);
const blockedAimLength = 40;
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
        this.aimMaterial.emissiveColor = aimColor;
        this.aimMaterial.disableLighting = true;
        this.aimMaterial.alpha = 0.2;
        // One unit long: its scaling gives its length.
        this.aimLine = MeshBuilder.CreateCylinder('noproj-aimLine', { height: 1, diameter: aimLineDiameter, tessellation: 16 }, GameRuntime.scene);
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
        const next = state.isRolling ? Roll : state.isMoving ? Running : Idle;
        if (!next || next === this.currentAnimation) {
            return;
        }
        this.currentAnimation?.stop().reset();
        this.currentAnimation = next;
        next.blendingSpeed = state.isRolling ? rollBlendingSpeed : blendingSpeed;
        if (state.isRolling) {
            next.start(false, next.getLength() / state.rollDuration);
        }
        else {
            next.start(true, state.isMoving ? state.movementSpeed / 90 : 1);
        }
    }

    private presentAimLine(state: PlayerPresentation) {
        this.aimLine.isVisible = state.isFiring && !state.isRolling;
        if (!this.aimLine.isVisible) {
            return;
        }
        const direction = state.rifleDirection;
        const length = state.isAimInArc ? state.range : blockedAimLength;
        const muzzle = this.rig.getMuzzlePosition(direction);
        this.aimLine.scaling.y = length;
        this.aimLine.position.set(muzzle.x + Math.sin(direction) * length / 2, muzzle.y, muzzle.z + Math.cos(direction) * length / 2);
        this.aimLine.rotation.y = direction;
        this.aimMaterial.emissiveColor = state.isAimInArc ? aimColor : blockedAimColor;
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
