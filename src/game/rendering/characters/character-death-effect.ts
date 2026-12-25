import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { drawAboveGrounds } from '../effects/particle-layer';

const modelCoverDuration = 0.12;

/** Covers a character before hiding it, then lets the cloud expand and fade. */
export class CharacterDeathEffect {
    private readonly particles;
    private readonly renderObserver;
    private readonly scene;
    private elapsedTime = 0;
    private hasRenderedParticles = false;
    private hasHiddenModel = false;
    private isDisposed = false;

    /** The optional color tints the mist; opacity remains controlled by the effect. */
    constructor(
        private readonly mesh: AbstractMesh,
        private readonly onFinished: () => void,
        color = new Color3(0.58, 0.22, 0.88),
    ) {
        this.scene = mesh.getScene();
        for (const part of [mesh, ...mesh.getChildMeshes()]) {
            part.refreshBoundingInfo({ applySkeleton: true, applyMorph: true });
            part.computeWorldMatrix(true);
        }
        const bounds = mesh.getHierarchyBoundingVectors(true, part => part.isVisible && part.isEnabled());
        const size = bounds.max.subtract(bounds.min);
        const particleSize = Math.max(0.1, Math.min(size.x, size.y, size.z)) * 1.2;
        const halfExtents = new Vector3(
            Math.max(0, (size.x - particleSize) / 2),
            Math.max(0, (size.y - particleSize) / 2),
            Math.max(0, (size.z - particleSize) / 2),
        );
        const particles = new ParticleSystem(`${mesh.name}-death-cloud`, 48, this.scene);
        this.particles = particles;
        particles.particleTexture = this.createCloudTexture(this.scene);
        particles.emitter = bounds.min.add(bounds.max).scale(0.5);
        particles.minEmitBox = halfExtents.scale(-1);
        particles.maxEmitBox = halfExtents;
        const direction = Vector3.Zero();
        particles.startPositionFunction = (worldMatrix, position) => {
            Vector3.TransformCoordinatesFromFloatsToRef(
                (Math.random() * 2 - 1) * halfExtents.x,
                (Math.random() * 2 - 1) * halfExtents.y,
                (Math.random() * 2 - 1) * halfExtents.z,
                worldMatrix,
                position,
            );
            const camera = this.scene.activeCamera;
            if (!camera) {
                return;
            }
            // Move along the view ray so opaque geometry cannot hide the covering particles.
            camera.globalPosition.subtractToRef(position, direction);
            direction.normalize();
            const distance = Math.min(
                direction.x === 0 ? Infinity : ((direction.x > 0 ? bounds.max.x : bounds.min.x) - position.x) / direction.x,
                direction.y === 0 ? Infinity : ((direction.y > 0 ? bounds.max.y : bounds.min.y) - position.y) / direction.y,
                direction.z === 0 ? Infinity : ((direction.z > 0 ? bounds.max.z : bounds.min.z) - position.z) / direction.z,
            );
            if (Number.isFinite(distance)) {
                direction.scaleInPlace(Math.max(0, distance) + particleSize * 0.02);
                position.addInPlace(direction);
            }
        };
        // Overlap the soft edges beyond the model bounds to conceal its silhouette.
        particles.minSize = particleSize * 1.25;
        particles.maxSize = particleSize * 1.75;
        particles.minLifeTime = 0.55;
        particles.maxLifeTime = 0.7;
        particles.manualEmitCount = particles.getCapacity();
        particles.emitRate = 0;
        // Keep particle lifetimes in seconds, like the model-cover timer.
        particles.updateSpeed = 1 / 60;
        particles.blendMode = ParticleSystem.BLENDMODE_STANDARD;
        drawAboveGrounds(particles, this.scene);
        const dispersionDistance = Math.max(size.x, size.y, size.z) * 0.6;
        particles.direction1 = new Vector3(-dispersionDistance * 0.9, dispersionDistance * 0.15, -dispersionDistance * 0.9);
        particles.direction2 = new Vector3(dispersionDistance * 0.9, dispersionDistance * 0.65, dispersionDistance * 0.9);
        particles.minEmitPower = 1;
        particles.maxEmitPower = 1.5;
        particles.minInitialRotation = 0;
        particles.maxInitialRotation = Math.PI * 2;
        particles.minAngularSpeed = -1.2;
        particles.maxAngularSpeed = 1.2;
        const highlight = Color3.Lerp(color, Color3.White(), 0.28);
        const shadow = color.scale(0.65);
        const lightColor = new Color4(highlight.r, highlight.g, highlight.b, 1);
        const shadowColor = new Color4(shadow.r, shadow.g, shadow.b, 1);
        particles.addColorGradient(0,
            new Color4(lightColor.r, lightColor.g, lightColor.b, 0),
            new Color4(shadowColor.r, shadowColor.g, shadowColor.b, 0),
        );
        particles.addColorGradient(0.12, lightColor, shadowColor);
        particles.addColorGradient(0.22, lightColor, shadowColor);
        particles.addColorGradient(0.6, new Color4(lightColor.r, lightColor.g, lightColor.b, 0.15));
        particles.addColorGradient(1, new Color4(lightColor.r, lightColor.g, lightColor.b, 0));
        particles.addSizeGradient(0, particles.minSize, particles.maxSize);
        particles.addSizeGradient(0.22, particles.minSize, particles.maxSize);
        particles.addSizeGradient(1, particles.minSize * 2.6, particles.maxSize * 2.6);
        particles.addVelocityGradient(0, 0);
        particles.addVelocityGradient(0.22, 0);
        particles.addVelocityGradient(0.4, 1);
        particles.addVelocityGradient(1, 1);
        particles.onBeforeDrawParticlesObservable.add(() => this.hasRenderedParticles = true);
        this.renderObserver = this.scene.onAfterRenderObservable.add(() => this.update());
        particles.start();
    }

    private update() {
        if (this.hasRenderedParticles) {
            this.elapsedTime += this.scene.getAnimationRatio() / 60;
            this.hasRenderedParticles = false;
        }
        // Wait for the cloud to be drawn over the still-visible model, including shader startup.
        if (!this.hasHiddenModel && this.elapsedTime >= modelCoverDuration) {
            this.mesh.setEnabled(false);
            this.hasHiddenModel = true;
        }
        if (this.hasHiddenModel && this.particles.getActiveCount() === 0) {
            this.onFinished();
        }
    }

    dispose() {
        if (this.isDisposed) {
            return;
        }
        this.isDisposed = true;
        this.scene.onAfterRenderObservable.remove(this.renderObserver);
        this.particles.dispose();
    }

    private createCloudTexture(scene: Scene) {
        const resolution = 128;
        const pixels = new Uint8Array(resolution * resolution * 4);
        for (let y = 0; y < resolution; y++) {
            for (let x = 0; x < resolution; x++) {
                const u = (x + 0.5) * 2 / resolution - 1;
                const v = (y + 0.5) * 2 / resolution - 1;
                const radius = Math.hypot(u, v);
                const edgeFade = Math.max(0, 1 - radius * radius);
                // Warped wisps break up the round billboard while keeping its edges transparent.
                const warpedU = u + 0.16 * Math.sin(v * 7 + Math.sin(u * 5));
                const warpedV = v + 0.16 * Math.sin(u * 6 - Math.sin(v * 4));
                const wisps = 0.72
                    + 0.18 * Math.sin(warpedU * 11 + warpedV * 7)
                    + 0.1 * Math.sin(warpedU * 21 - warpedV * 15);
                const opacity = Math.exp(-2.2 * radius * radius) * edgeFade * edgeFade * wisps;
                const offset = (y * resolution + x) * 4;
                pixels[offset] = 255;
                pixels[offset + 1] = 255;
                pixels[offset + 2] = 255;
                pixels[offset + 3] = Math.round(255 * opacity);
            }
        }
        return RawTexture.CreateRGBATexture(pixels, resolution, resolution, scene);
    }
}
