import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { createWobble, groundAlphaIndex, roughness } from './soft-edge';

/** Distance between two points of the disc edge: small enough for a ragged edge. */
const edgeStep = 6;
/** Wavelengths of the edge wobble, in world units, as on the roads. */
const wobbleWaves = [{ length: 140, weight: 0.5 }, { length: 47, weight: 0.3 }, { length: 19, weight: 0.2 }];
/** Wobble of the core and outer edges, as ratios of the fringe width. */
const edgeWobble = { core: 0.35, outer: 0.4 };
/** The fringe never gets thinner than this. */
const minFringe = 5;

export interface SoftDiscOptions {
    radius: number;
    /** World units covered by one repeat of the texture. */
    textureSize: number;
    /** Width of the band fading into the ground around, centered on the radius; 0 gives a plain, opaque disc. */
    fringe: number;
}

/**
 * A flat disc on the ground plane, centered on its origin. With a fringe, it is opaque up to a wobbling core edge,
 * then fades out (vertex alpha) up to a wobbling outer edge.
 */
export function createSoftDisc(scene: Scene, name: string, { radius, textureSize, fringe }: SoftDiscOptions): Mesh {
    const outerRadius = radius + fringe / 2;
    const segments = Math.max(24, Math.ceil(2 * Math.PI * outerRadius / edgeStep));
    // Whole wave counts around the disc, so that the edge closes on itself.
    const waves = wobbleWaves.map(wave => ({ frequency: Math.max(1, Math.round(2 * Math.PI * radius / wave.length)), weight: wave.weight }));
    const wobble = createWobble(`${name}edge`, waves);

    const positions = [0, 0, 0];
    const outer: number[] = [];
    const indices: number[] = [];
    for (let index = 0; index < segments; index++) {
        const turn = index / segments;
        const angle = 2 * Math.PI * turn;
        const edge = wobble(turn);
        const core = fringe > 0 ? radius - fringe / 2 + fringe * edgeWobble.core * (edge + roughness(`${name}core${index}`)) : radius;
        const far = Math.max(radius + fringe / 2 + fringe * edgeWobble.outer * (edge + roughness(`${name}outer${index}`)), core + minFringe);
        positions.push(core * Math.cos(angle), 0, core * Math.sin(angle));
        outer.push(far * Math.cos(angle), 0, far * Math.sin(angle));
        const next = (index + 1) % segments;
        indices.push(0, 1 + index, 1 + next);
        if (fringe > 0) {
            const [core1, core2, outer1, outer2] = [1 + index, 1 + next, 1 + segments + index, 1 + segments + next];
            indices.push(core1, outer2, core2, core1, outer1, outer2);
        }
    }
    if (fringe > 0) {
        positions.push(...outer);
    }

    const vertexCount = positions.length / 3;
    const vertexData = new VertexData();
    vertexData.positions = positions;
    vertexData.indices = indices;
    vertexData.normals = Array.from({ length: vertexCount }, () => [0, 1, 0]).flat();
    // Mapped on the ground plane, so that the texture keeps its size whatever the radius.
    vertexData.uvs = Array.from({ length: vertexCount }, (_, vertex) => [positions[vertex * 3] / textureSize, positions[vertex * 3 + 2] / textureSize]).flat();
    if (fringe > 0) {
        vertexData.colors = Array.from({ length: vertexCount }, (_, vertex) => [1, 1, 1, vertex <= segments ? 1 : 0]).flat();
    }

    const mesh = new Mesh(name, scene);
    vertexData.applyToMesh(mesh);
    mesh.hasVertexAlpha = fringe > 0;
    mesh.alphaIndex = groundAlphaIndex;
    return mesh;
}
