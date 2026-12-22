import { Animation } from '@babylonjs/core/Animations/animation.js';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
import { Ray } from '@babylonjs/core/Culling/ray.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess.js';
import { takeUntil } from 'rxjs';
import type { Impact } from '../../gameplay/combat/impact.interface';
import type { Position } from '../../math/position';
import { GameRuntime } from '../../runtime/game-runtime';
import { Anim } from '../animation/anim';
import type { PlayerView } from '../characters/player-view';
import { LightingManager } from '../lighting/lighting';
import { CameraShake } from './camera-shake';

export class WorldView {

    worldX: number = 0;
    worldY: number = 0;

    private _camera: UniversalCamera | null = null;
    private get camera(): UniversalCamera {
        if (!this._camera) {
            throw new Error('World must be generated before accessing the camera');
        }
        return this._camera;
    }
    private readonly cameraX: number = 0;
    private cameraY: number = 250;
    private readonly cameraZ: number = -170;

    private readonly initCameraY: number = 40;
    private readonly initCameraZ: number = 25;

    private readonly currentObstacleMeshes = new Set<AbstractMesh>();
    private readonly obstacleRay = new Ray(Vector3.Zero(), Vector3.Zero());
    private readonly isCameraObstacle = (mesh: AbstractMesh) => mesh instanceof InstancedMesh && mesh.isPickable && mesh.isEnabled();
    private readonly ghostMeshes = new Map<InstancedMesh, InstancedMesh>();
    private readonly ghostAssets = new Map<Mesh, { source: Mesh; availableInstances: InstancedMesh[] }>();

    /** The camera flies in when the game appears, until the player moves. */
    private isIntroPlaying = true;

    private readonly shake = new CameraShake();

    private readonly lightingManager = LightingManager.getInstance();
    constructor(private readonly player: PlayerView) {
        GameRuntime.scene.onBeforeRenderObservable.add((scene) => {
            if (scene.getFrameId() % 10 === 0) {
                this.setCameraObstacleSemiTransparent();
            }
        });
    }

    generateWorld() {
        this._camera = new UniversalCamera('camera', new Vector3(0, 0, 0), GameRuntime.scene);
        this.camera.maxZ = this.cameraY * 2;
        new FxaaPostProcess('fxaa', 1.0, this.camera, undefined, GameRuntime.engine);

        this.setCameraPosition(this.player.position.x, this.player.position.z);

        const finalCameraPos = new Vector3(this.player.position.x + this.cameraX, this.cameraY, this.player.position.z + this.cameraZ);

        this.camera.position = new Vector3(this.player.position.x, this.initCameraY, this.player.position.z + this.initCameraZ);
        const initRot = this.camera.rotation?.clone() ?? Vector3.Zero();
        this.camera.rotation = initRot.clone().addInPlace(new Vector3(0, Math.PI, 0));

        GameRuntime.hideLoadingScreen$.pipe(takeUntil(GameRuntime.disposed$)).subscribe(() => {
            const posAnim = Animation.CreateAndStartAnimation('initCamera1', this.camera, 'position', 30, 120, this.camera.position, finalCameraPos, 2, Anim.cubicEaseInOut, () => this.isIntroPlaying = false);
            const rotAnim = Animation.CreateAndStartAnimation('initCamera2', this.camera, 'rotation', 30, 120, this.camera.rotation, initRot, 2, Anim.cubicEaseInOut);
            this.player.playerMoved$.pipe(takeUntil(GameRuntime.disposed$)).subscribe((moved) => {
                if (moved) {
                    this.isIntroPlaying = false;
                    posAnim?.stop();
                    rotAnim?.stop();
                }
            });
        });
    }

    present({ playerPosition, impacts }: { readonly playerPosition: Position, readonly impacts: readonly Impact[] }) {
        impacts.forEach(impact => this.shake.play(impact));
        this.shake.update(GameRuntime.engine.getDeltaTime() / 1000);
        if (!this.isIntroPlaying) {
            // Set again on every frame, and turned to the player before the shake: nothing of it lasts.
            this.setCameraPosition(playerPosition.x, playerPosition.z);
            this.camera.position.addInPlace(this.shake.offset);
        }
    }

    setCameraPosition(x: number, y: number) {
        this.worldX = x;
        this.worldY = y;

        this.camera.position.set(x + this.cameraX, this.cameraY, y + this.cameraZ);
        this.camera.setTarget(this.player.mesh.position);

        this.lightingManager.setSunPosition(x, y);

    }

    private setCameraObstacleSemiTransparent() {
        this.obstacleRay.origin.copyFrom(this.camera.position);
        this.player.mesh.position.subtractToRef(this.camera.position, this.obstacleRay.direction);
        this.obstacleRay.direction.normalize();
        const hitResults = GameRuntime.scene.multiPickWithRay(this.obstacleRay, this.isCameraObstacle);

        const currentMeshes = this.currentObstacleMeshes;
        currentMeshes.clear();
        if (hitResults) {
            for (const hit of hitResults) {
                if (!hit.pickedPoint || hit.pickedPoint.y < 20 || !hit.pickedMesh) {
                    continue;
                }
                const mesh = hit.pickedMesh;
                currentMeshes.add(mesh);

                if (mesh instanceof InstancedMesh && !this.ghostMeshes.has(mesh)) {
                    this.setMeshTransparent(mesh);
                }
            }
        }

        for (const mesh of this.ghostMeshes.keys()) {
            if (!currentMeshes.has(mesh)) {
                this.resetMeshTransparency(mesh);
            }
        }
    }

    private getGhostAsset(sourceMesh: Mesh) {
        const existingAsset = this.ghostAssets.get(sourceMesh);
        if (existingAsset) {
            return existingAsset;
        }

        const material = sourceMesh.material;
        const ghostMaterial = material instanceof MultiMaterial
            ? material.clone(`ghost-${material.name}`, true)
            : material?.clone(`ghost-${material.name}`);
        if (!ghostMaterial) {
            return;
        }

        const materials = ghostMaterial instanceof MultiMaterial ? ghostMaterial.subMaterials : [ghostMaterial];
        for (const subMaterial of materials) {
            if (subMaterial) {
                subMaterial.transparencyMode = Material.MATERIAL_ALPHABLEND;
                subMaterial.alpha = 0.2;
            }
        }

        const source = sourceMesh.clone(`ghost-${sourceMesh.name}`, null, true);
        source.material = ghostMaterial;
        source.isVisible = false;
        source.isPickable = false;
        source.checkCollisions = false;
        const asset = { source, availableInstances: new Array<InstancedMesh>() };
        this.ghostAssets.set(sourceMesh, asset);
        return asset;
    }

    private setMeshTransparent(mesh: InstancedMesh): void {
        const asset = this.getGhostAsset(mesh.sourceMesh);
        if (!asset) {
            return;
        }

        const ghostMesh = asset.availableInstances.pop() ?? asset.source.createInstance(`ghost-${mesh.name}`);
        ghostMesh.parent = mesh.parent;
        ghostMesh.position = mesh.position;
        ghostMesh.rotation = mesh.rotation;
        ghostMesh.rotationQuaternion = mesh.rotationQuaternion;
        ghostMesh.scaling = mesh.scaling;
        ghostMesh.isPickable = false;
        ghostMesh.checkCollisions = false;
        ghostMesh.setEnabled(true);
        this.lightingManager.shadowGenerator.addShadowCaster(ghostMesh);
        this.ghostMeshes.set(mesh, ghostMesh);
        GameRuntime.schedule(() => {
            mesh.isVisible = false;
        }, 50);
    }


    private resetMeshTransparency(mesh: InstancedMesh): void {
        if (!mesh.isDisposed()) {
            mesh.isVisible = true;
        }

        const ghostMesh = this.ghostMeshes.get(mesh);
        if (!ghostMesh) {
            return;
        }

        this.lightingManager.shadowGenerator.removeShadowCaster(ghostMesh);
        ghostMesh.setEnabled(false);
        ghostMesh.parent = null;
        this.ghostAssets.get(mesh.sourceMesh)?.availableInstances.push(ghostMesh);
        this.ghostMeshes.delete(mesh);
    }


    public setCameraHeight(y: number) {
        this.cameraY = y;
        this.camera.position.y = y;
        this.camera.maxZ = y * 2;
        this.camera.setTarget(this.player.mesh.position);
    }
}
