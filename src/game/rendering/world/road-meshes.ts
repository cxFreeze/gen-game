import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Point2D } from '../../math/geometry';
import type { Road } from '../../gameplay/world/road-network';
import { AssetManager, townGroundTextureSize } from '../assets/assets';
import { createWobble, roadAlphaIndex, roughness } from './soft-edge';

/** Each road lies slightly above the previous one, so that junctions and crossings never flicker. */
const roadLayerHeight = 0.02;
/** Distance between two cross sections of the ribbon: small enough for a ragged edge. */
const sectionStep = 6;
/**
 * The road is opaque up to its core edge, then fades into the grass up to its outer edge.
 * Both edges wobble along the road, as ratios of its half width.
 */
const edges = {
    core: { ratio: 0.7, wobble: 0.25 },
    outer: { ratio: 1.3, wobble: 0.3 },
};
/** Edge wobble along the road: waves 140, 47 and 19 units long. */
const wobbleWaves = [{ frequency: 1 / 140, weight: 0.5 }, { frequency: 1 / 47, weight: 0.3 }, { frequency: 1 / 19, weight: 0.2 }];
/** The road fades out over this length at an end in a place, into its ground. */
const endFadeLength = 40;

/** One flat ribbon per road, laid on the ground once for the whole session. */
export function createRoadMeshes(scene: Scene, roads: readonly Road[]): Mesh[] {
    return roads
        .filter(road => road.points.length > 1)
        .map((road, index) => createRoadMesh(scene, road, `road${index}`, index));
}

/** Four strips across the road: fading fringe, opaque core, fading fringe. */
function createRoadMesh(scene: Scene, road: Road, name: string, layer: number): Mesh {
    const height = (layer + 1) * roadLayerHeight;
    const sections = resample(road.points, sectionStep);
    const total = sections[sections.length - 1].travelled;
    const halfWidth = road.width / 2;
    // An end on another road stays opaque, so that no grass shows at a crossing, even at a right angle:
    // branches start on a road, links start and end on the main roads. Main and lair roads start in a place.
    const fadesAt = { start: road.kind === 'main' || road.kind === 'lair', end: road.kind !== 'link' };
    const leftWobble = createWobble(`${name}left`, wobbleWaves);
    const rightWobble = createWobble(`${name}right`, wobbleWaves);

    const paths: Vector3[][] = [[], [], [], []];
    const alphas: number[][] = [[], [], [], []];
    sections.forEach(({ point, direction, travelled }, index) => {
        const side = { x: -direction.y, y: direction.x };
        const left = leftWobble(travelled);
        const right = rightWobble(travelled);
        const edge = (ratio: { ratio: number; wobble: number }, wobble: number, seed: string) => ratio.ratio + ratio.wobble * (wobble + roughness(`${name}${seed}${index}`));
        // Left outer, left core, right core, right outer, as offsets along the left side.
        const offsets = [
            edge(edges.outer, left, 'lo'),
            edge(edges.core, left, 'lc'),
            -edge(edges.core, right, 'rc'),
            -edge(edges.outer, right, 'ro'),
        ].map(offset => offset * halfWidth);
        const coreAlpha = Math.min(1, fadesAt.start ? travelled / endFadeLength : 1, fadesAt.end ? (total - travelled) / endFadeLength : 1);
        offsets.forEach((offset, strip) => {
            // Gameplay (x, y) is the Babylon ground plane (x, z).
            paths[strip].push(new Vector3(point.x + side.x * offset, height, point.y + side.y * offset));
            alphas[strip].push(strip === 0 || strip === 3 ? 0 : coreAlpha);
        });
    });

    // Mapped on the ground plane at the town ground scale: where roads overlap at a fork, the texture matches.
    const vertices = paths.flat();
    const uvs = vertices.map(vertex => new Vector2(vertex.x / townGroundTextureSize, vertex.z / townGroundTextureSize));
    const colors = alphas.flat().map(alpha => new Color4(1, 1, 1, alpha));
    const mesh = MeshBuilder.CreateRibbon(name, { pathArray: paths, uvs, colors }, scene);
    mesh.hasVertexAlpha = true;
    mesh.alphaIndex = roadAlphaIndex(layer);
    mesh.material = AssetManager.roadMaterial;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    return mesh;
}

/** Points about every `step` units along the line, with the smoothly turning line direction and the distance travelled. */
function resample(points: readonly Point2D[], step: number): Array<{ point: Point2D; direction: Point2D; travelled: number }> {
    const tangents = points.map((_, index) => normalize({
        x: points[Math.min(points.length - 1, index + 1)].x - points[Math.max(0, index - 1)].x,
        y: points[Math.min(points.length - 1, index + 1)].y - points[Math.max(0, index - 1)].y,
    }));
    const sections: Array<{ point: Point2D; direction: Point2D; travelled: number }> = [];
    let travelled = 0;
    for (let index = 1; index < points.length; index++) {
        const from = points[index - 1];
        const to = points[index];
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const count = Math.max(1, Math.round(length / step));
        for (let sample = 0; sample < count; sample++) {
            const ratio = sample / count;
            sections.push({
                point: { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio },
                direction: normalize({
                    x: tangents[index - 1].x + (tangents[index].x - tangents[index - 1].x) * ratio,
                    y: tangents[index - 1].y + (tangents[index].y - tangents[index - 1].y) * ratio,
                }),
                travelled: travelled + length * ratio,
            });
        }
        travelled += length;
    }
    sections.push({ point: points[points.length - 1], direction: tangents[tangents.length - 1], travelled });
    return sections;
}

function normalize(vector: Point2D): Point2D {
    const length = Math.hypot(vector.x, vector.y) || 1;
    return { x: vector.x / length, y: vector.y / length };
}
