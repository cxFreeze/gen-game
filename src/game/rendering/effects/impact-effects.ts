import type { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js';
import { GameRuntime } from '../../runtime/game-runtime';
import { AssetManager } from '../assets/assets';
import { drawAboveGrounds } from './particle-layer';

/** Beyond this many impacts at once, a new one takes over the oldest. */
const maxImpactCount = 16;
/** Reach of the sparks of a simple impact, in world units. */
const sparkReach = 12;

/** Sparks where projectiles hit. The particle systems are reused and share one texture. */
export class ImpactEffects {
    /** From the least to the most recently played. */
    private readonly systems: ParticleSystem[] = [];

    /** An explosion throws bigger sparks as far as its radius. */
    play(position: Vector3, color: Color3, reach = sparkReach) {
        const scale = reach / sparkReach;
        const particles = this.takeSystem();
        this.systems.push(particles);
        particles.emitter = position.clone();
        particles.color1.set(color.r, color.g, color.b, 1);
        particles.color2.set(color.r * 0.7, color.g * 0.7, color.b * 0.7, 1);
        particles.minSize = 2 * Math.sqrt(scale);
        particles.maxSize = 5 * Math.sqrt(scale);
        particles.minEmitPower = 20 * scale;
        particles.maxEmitPower = 40 * scale;
        particles.start();
    }

    private takeSystem(): ParticleSystem {
        const idleIndex = this.systems.findIndex(particles => !particles.isStarted());
        const index = idleIndex < 0 && this.systems.length >= maxImpactCount ? 0 : idleIndex;
        return index < 0 ? this.createSystem() : this.systems.splice(index, 1)[0];
    }

    private createSystem() {
        const particles = new ParticleSystem('impact', 100, GameRuntime.scene);
        drawAboveGrounds(particles, GameRuntime.scene);
        particles.particleTexture = AssetManager.flareSprite;
        particles.color1 = new Color4();
        particles.color2 = new Color4();
        particles.colorDead = new Color4(0, 0, 0, 0);
        particles.minLifeTime = 0.1;
        particles.maxLifeTime = 0.3;
        particles.emitRate = 500;
        // In the time unit of the particles, 0.01 per frame at 60 frames per second: about 0.2 s.
        particles.targetStopDuration = 0.12;
        particles.direction1 = new Vector3(-1, 1, -1);
        particles.direction2 = new Vector3(1, 1, 1);
        particles.gravity = new Vector3(0, -25, 0);
        return particles;
    }

    dispose() {
        // The texture belongs to the asset manager.
        this.systems.forEach(particles => particles.dispose(false));
        this.systems.length = 0;
    }
}
