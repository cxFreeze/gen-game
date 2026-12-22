import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';

const visibleDuration = 10;
const healthDuration = 0.16;
const damageDelay = 0.12;
const damageDuration = 0.35;
const barWidth = 70;
const barHeight = 8;
const border = 1;
const innerLeft = -barWidth / 2 + border;
const innerWidth = barWidth - 2 * border;
const innerTop = barHeight / 2 - border;

const backgroundColor = new Color4(0.08, 0.09, 0.1, 1);
const damageColor = new Color4(0.70, 0.80, 0.80, 1);
const healthColor = new Color4(0.80, 0.35, 0.35, 1);

/** Quad index of each fill segment; quads 0-3 are the static border. */
const healthQuad = 4;
const damageQuad = 5;
const emptyQuad = 6;
const quadCount = 7;

/**
 * A camera-facing bar with a delayed damage trail, created only after an impact.
 * The bar is a single mesh of side-by-side quads that never overlap, so its parts
 * cannot fight for the same depth.
 */
export class CharacterHealthBar {
    private static readonly materialByScene = new WeakMap<Scene, StandardMaterial>();
    private readonly scene;
    private readonly bar;
    private readonly positions = new Float32Array(quadCount * 4 * 3);
    private readonly renderObserver;
    private readonly viewPosition = Vector3.Zero();
    private readonly screenUp = Vector3.Zero();
    private elapsedTime = 0;
    private targetRatio = 1;
    private healthRatio = 1;
    private damageRatio = 1;
    private initialHealthRatio = 1;
    private initialDamageRatio = 1;
    private isVisible = false;
    private isDisposed = false;

    /** Without a height above the origin of the character, the bar follows the visible bounds of its model. */
    constructor(private readonly characterMesh: AbstractMesh, private readonly onFinished: () => void, private readonly height?: number) {
        this.scene = characterMesh.getScene();
        this.bar = this.createBar();
        this.bar.setEnabled(false);
        this.renderObserver = this.scene.onBeforeRenderObservable.add(() => this.update());
    }

    show(previousHealth: number, currentHealth: number, maxHealth: number) {
        if (this.isDisposed) {
            return;
        }
        const previousRatio = Math.max(0, Math.min(1, previousHealth / maxHealth));
        this.initialHealthRatio = this.isVisible ? this.healthRatio : previousRatio;
        this.initialDamageRatio = this.isVisible ? Math.max(previousRatio, this.damageRatio) : previousRatio;
        this.targetRatio = Math.max(0, Math.min(1, currentHealth / maxHealth));
        this.elapsedTime = 0;
        this.isVisible = true;
        this.setFill(this.initialHealthRatio, this.initialDamageRatio);
        this.updatePosition();
    }

    private getMaterial() {
        const existingMaterial = CharacterHealthBar.materialByScene.get(this.scene);
        if (existingMaterial) {
            return existingMaterial;
        }
        // The scene owns this material and disposes it when it is destroyed.
        // Unlit: the output color is the emissive white multiplied by the vertex colors.
        const material = new StandardMaterial('health-bar-material', this.scene);
        material.disableLighting = true;
        material.emissiveColor = Color3.White();
        material.backFaceCulling = false;
        CharacterHealthBar.materialByScene.set(this.scene, material);
        return material;
    }

    private createBar() {
        const left = -barWidth / 2;
        const right = barWidth / 2;
        const bottom = -barHeight / 2;
        const top = barHeight / 2;
        this.setQuad(0, left, right, innerTop, top);
        this.setQuad(1, left, right, bottom, -innerTop);
        this.setQuad(2, left, innerLeft, -innerTop, innerTop);
        this.setQuad(3, innerLeft + innerWidth, right, -innerTop, innerTop);
        this.setFillQuads(1, 1);

        const quadColors = [backgroundColor, backgroundColor, backgroundColor, backgroundColor, healthColor, damageColor, backgroundColor];
        const colors = quadColors.flatMap(color => Array<number[]>(4).fill(color.asArray()).flat());
        const indices = quadColors.flatMap((_, quad) => [0, 1, 2, 0, 2, 3].map(index => quad * 4 + index));
        const normals = Array<number[]>(quadCount * 4).fill([0, 0, -1]).flat();

        const vertexData = new VertexData();
        vertexData.positions = this.positions;
        vertexData.indices = indices;
        vertexData.normals = normals;
        vertexData.colors = colors;

        const mesh = new Mesh(`${this.characterMesh.name}-health-bar`, this.scene);
        vertexData.applyToMesh(mesh, true);
        mesh.material = this.getMaterial();
        mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
        mesh.isPickable = false;
        mesh.renderingGroupId = this.characterMesh.renderingGroupId;
        return mesh;
    }

    private setQuad(quad: number, left: number, right: number, bottom: number, top: number) {
        this.positions.set([left, bottom, 0, right, bottom, 0, right, top, 0, left, top, 0], quad * 12);
    }

    /** Lays health, damage trail and empty background side by side without overlap. */
    private setFillQuads(healthRatio: number, damageRatio: number) {
        const healthEnd = innerLeft + innerWidth * healthRatio;
        const damageEnd = innerLeft + innerWidth * Math.max(healthRatio, damageRatio);
        const innerRight = innerLeft + innerWidth;
        this.setQuad(healthQuad, innerLeft, healthEnd, -innerTop, innerTop);
        this.setQuad(damageQuad, healthEnd, damageEnd, -innerTop, innerTop);
        this.setQuad(emptyQuad, damageEnd, innerRight, -innerTop, innerTop);
    }

    private update() {
        if (!this.isVisible || this.isDisposed) {
            return;
        }
        this.elapsedTime += this.scene.getAnimationRatio() / 60;
        if (this.elapsedTime >= visibleDuration || this.characterMesh.isDisposed()) {
            this.dispose();
            return;
        }
        const healthRatio = this.getAnimatedRatio(this.initialHealthRatio, 0, healthDuration);
        const damageRatio = this.getAnimatedRatio(this.initialDamageRatio, damageDelay, damageDuration);
        if (healthRatio !== this.healthRatio || damageRatio !== this.damageRatio) {
            this.setFill(healthRatio, damageRatio);
        }
        this.updatePosition();
    }

    private getAnimatedRatio(initialRatio: number, delay: number, duration: number) {
        const progress = Math.max(0, Math.min(1, (this.elapsedTime - delay) / duration));
        const easedProgress = 1 - (1 - progress) ** 3;
        return initialRatio + (this.targetRatio - initialRatio) * easedProgress;
    }

    private setFill(healthRatio: number, damageRatio: number) {
        this.healthRatio = healthRatio;
        this.damageRatio = damageRatio;
        this.setFillQuads(healthRatio, damageRatio);
        this.bar.updateVerticesData(VertexBuffer.PositionKind, this.positions);
    }

    private updatePosition() {
        const camera = this.scene.activeCamera;
        this.bar.setEnabled(!!camera && this.characterMesh.isEnabled());
        if (!camera) {
            return;
        }
        if (this.height === undefined) {
            const bounds = this.characterMesh.getHierarchyBoundingVectors(true, mesh => mesh.isVisible && mesh.isEnabled());
            this.bar.position.set((bounds.min.x + bounds.max.x) / 2, bounds.max.y * 1.2, (bounds.min.z + bounds.max.z) / 2);
        }
        else {
            const { x, y, z } = this.characterMesh.position;
            this.bar.position.set(x, y + this.height, z);
        }
        const engine = this.scene.getEngine();
        const viewportHeight = engine.getRenderHeight() * engine.getHardwareScalingLevel() * camera.viewport.height;
        let depth = 1;
        if (camera.mode === Camera.PERSPECTIVE_CAMERA) {
            Vector3.TransformCoordinatesToRef(this.bar.position, camera.getViewMatrix(), this.viewPosition);
            depth = Math.max(camera.minZ, Math.abs(this.viewPosition.z));
        }
        const worldUnitsPerPixel = 2 * depth / (viewportHeight * Math.abs(camera.getProjectionMatrix().m[5]));
        this.bar.scaling.setAll(worldUnitsPerPixel);
        Vector3.TransformNormalFromFloatsToRef(0, 1, 0, camera.getWorldMatrix(), this.screenUp);
        this.screenUp.normalize().scaleInPlace((8 + barHeight / 2) * worldUnitsPerPixel);
        this.bar.position.addInPlace(this.screenUp);
    }

    dispose() {
        if (this.isDisposed) {
            return;
        }
        this.isDisposed = true;
        this.scene.onBeforeRenderObservable.remove(this.renderObserver);
        this.bar.dispose();
        this.onFinished();
    }
}
