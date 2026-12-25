import type { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js';
import type { Scene } from '@babylonjs/core/scene.js';

/** The world is in rendering group 0. */
const particleRenderingGroup = 1;

/**
 * Draws particles over the soft grounds, the roads and the marks. In a rendering group, Babylon draws the particles
 * before the transparent meshes, whatever their alpha index, and particles write no depth: a transparent road under
 * a cloud would cover it. A later group is drawn after the whole world. It keeps the depth of the world, so that
 * trees, houses and characters still hide the particles behind them.
 */
export function drawAboveGrounds(particles: ParticleSystem, scene: Scene) {
    scene.setRenderingAutoClearDepthStencil(particleRenderingGroup, false);
    particles.renderingGroupId = particleRenderingGroup;
}
