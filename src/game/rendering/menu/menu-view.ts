import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { AssetContainer } from '@babylonjs/core/assetContainer.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { playerModelPath, rifleModelPath } from '../assets/asset-catalog';
import { attachRifle } from '../characters/player-rig';

/** Presents the player model, holding its rifle, without creating a gameplay session. */
export class MenuView {
    private readonly camera;
    private container: AssetContainer | undefined;
    private rifleContainer: AssetContainer | undefined;
    private rifle: AbstractMesh | undefined;
    private currentAnimation: AnimationGroup | undefined;
    private modelRadius = 1;
    private readonly modelCorners: Vector3[] = [];

    constructor(private readonly scene: Scene) {
        scene.clearColor = new Color4(0, 0, 0, 0);
        this.camera = new ArcRotateCamera('menu-camera', Math.PI / 2 + Math.PI / 12, Math.PI / 2 - 0.15, 4, Vector3.Zero(), scene);
        this.camera.minZ = 0.01;

        const ambient = new HemisphericLight('menu-ambient', Vector3.Up(), scene);
        ambient.intensity = 0.8;
        ambient.groundColor = new Color3(0.2, 0.18, 0.13);
        const key = new DirectionalLight('menu-key', new Vector3(-1, -2, -2), scene);
        key.intensity = 1.2;
        key.diffuse = new Color3(1, 0.86, 0.65);
    }

    async load(signal: AbortSignal, animationName: 'Idle' | 'Running' = 'Idle') {
        signal.throwIfAborted();
        const [container, rifleContainer] = await Promise.all([
            LoadAssetContainerAsync(playerModelPath, this.scene),
            LoadAssetContainerAsync(rifleModelPath, this.scene),
        ]);
        if (signal.aborted) {
            container.dispose();
            rifleContainer.dispose();
            signal.throwIfAborted();
        }
        this.container = container;
        this.rifleContainer = rifleContainer;
        container.addAllToScene();
        rifleContainer.addAllToScene();

        const model = new TransformNode('menu-player', this.scene);
        for (const node of container.rootNodes) {
            node.parent = model;
        }
        this.holdRifle(container, rifleContainer);
        for (const animation of container.animationGroups) {
            animation.stop();
        }
        const previewAnimations = container.animationGroups.filter(animation => animation.name === 'Idle' || animation.name === 'Running');
        const initialAnimation = previewAnimations.find(animation => animation.name === animationName);
        if (!initialAnimation) {
            throw new Error(`The player model has no ${animationName} animation`);
        }
        this.frameAnimatedModel(model, container, previewAnimations, initialAnimation);
        for (const animation of previewAnimations) {
            animation.enableBlending = true;
            animation.blendingSpeed = 0.06;
        }
        this.setAnimation(animationName);
    }

    private holdRifle(container: AssetContainer, rifleContainer: AssetContainer) {
        const player = container.meshes.find(mesh => mesh.skeleton);
        const rifle = rifleContainer.meshes.find(mesh => mesh.getTotalVertices() > 0);
        if (!player || !rifle) {
            throw new Error('The player or its rifle has no model');
        }
        attachRifle(rifle, player);
        this.rifle = rifle;
    }

    setAnimation(animationName: 'Idle' | 'Running') {
        const container = this.container;
        if (!container) {
            return;
        }
        const animation = container.animationGroups.find(group => group.name === animationName);
        if (!animation) {
            throw new Error(`The player model has no ${animationName} animation`);
        }
        if (this.currentAnimation === animation) {
            return;
        }
        this.currentAnimation?.stop().reset();
        animation.start(true);
        this.currentAnimation = animation;
    }

    private frameAnimatedModel(model: TransformNode, container: AssetContainer, animations: AnimationGroup[], initialAnimation: AnimationGroup) {
        let min = new Vector3(Infinity, Infinity, Infinity);
        let max = new Vector3(-Infinity, -Infinity, -Infinity);
        const sampleCount = 24;

        // Frame both poses once so switching clips does not move the camera.
        for (const animation of animations) {
            animation.enableBlending = false;
            animation.start(true);
            for (let sample = 0; sample <= sampleCount; sample++) {
                animation.goToFrame(animation.from + (animation.to - animation.from) * sample / sampleCount);
                this.refreshModelBounds(container);
                // The rifle hangs from a bone, outside the model's hierarchy.
                for (const bounds of [model.getHierarchyBoundingVectors(), this.rifle?.getHierarchyBoundingVectors()]) {
                    if (bounds) {
                        min = Vector3.Minimize(min, bounds.min);
                        max = Vector3.Maximize(max, bounds.max);
                    }
                }
            }
            animation.stop();
        }
        initialAnimation.start(true);
        initialAnimation.goToFrame(initialAnimation.from);
        initialAnimation.stop();
        this.refreshModelBounds(container);

        const center = min.add(max).scale(0.5);
        this.camera.setTarget(center);
        this.modelCorners.length = 0;
        for (const x of [min.x, max.x]) {
            for (const y of [min.y, max.y]) {
                for (const z of [min.z, max.z]) {
                    this.modelCorners.push(new Vector3(x, y, z).subtract(center));
                }
            }
        }
        this.modelRadius = Math.max(Vector3.Distance(min, max) / 2, 0.1);
        this.resize();
    }

    private refreshModelBounds(container: AssetContainer) {
        for (const skeleton of container.skeletons) {
            skeleton.prepare(true);
        }
        for (const mesh of container.meshes) {
            if (mesh.getTotalVertices() > 0) {
                mesh.refreshBoundingInfo({ applySkeleton: true, applyMorph: true });
            }
        }
    }

    resize() {
        const aspectRatio = this.scene.getEngine().getAspectRatio(this.camera);
        const halfVerticalFov = this.camera.fov / 2;
        const halfHorizontalFov = Math.atan(Math.tan(halfVerticalFov) * aspectRatio);
        this.camera.radius = this.modelRadius / Math.sin(Math.min(halfVerticalFov, halfHorizontalFov)) * 0.918;
        const viewMatrix = this.camera.getViewMatrix(true);
        const frameMargin = 0.94;
        for (const corner of this.modelCorners) {
            const offset = Vector3.TransformNormal(corner, viewMatrix);
            const requiredDistance = Math.max(
                Math.abs(offset.x) / (Math.tan(halfHorizontalFov) * frameMargin),
                Math.abs(offset.y) / (Math.tan(halfVerticalFov) * frameMargin),
            ) + offset.z;
            this.camera.radius = Math.max(this.camera.radius, requiredDistance);
        }
        this.camera.maxZ = Math.max(this.camera.radius * 20, 100);
    }

    dispose() {
        this.rifleContainer?.dispose();
        this.rifleContainer = undefined;
        this.rifle = undefined;
        this.container?.dispose();
        this.container = undefined;
        this.currentAnimation = undefined;
    }
}
