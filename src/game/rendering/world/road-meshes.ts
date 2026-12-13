import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Road } from '../../gameplay/world/road-network';
import { AssetManager, townGroundTextureSize } from '../assets/assets';

/** Each road lies slightly above the previous one, so that junctions and crossings never flicker. */
const roadLayerHeight = 0.02;

/** One flat ribbon per road, laid on the ground once for the whole session. */
export function createRoadMeshes(scene: Scene, roads: readonly Road[]): Mesh[] {
    return roads
        .filter(road => road.points.length > 1)
        .map((road, index) => createRoadMesh(scene, road, `road${index}`, (index + 1) * roadLayerHeight));
}

function createRoadMesh(scene: Scene, road: Road, name: string, height: number): Mesh {
    const { points } = road;
    const halfWidth = road.width / 2;
    const left: Vector3[] = [];
    const right: Vector3[] = [];
    points.forEach((point, index) => {
        const before = points[Math.max(0, index - 1)];
        const after = points[Math.min(points.length - 1, index + 1)];
        const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
        const sideX = -(after.y - before.y) / length * halfWidth;
        const sideY = (after.x - before.x) / length * halfWidth;
        // Gameplay (x, y) is the Babylon ground plane (x, z).
        left.push(new Vector3(point.x + sideX, height, point.y + sideY));
        right.push(new Vector3(point.x - sideX, height, point.y - sideY));
    });

    // Mapped on the ground plane at the town ground scale: where roads overlap at a fork, the texture matches.
    const toUv = (vertex: Vector3) => new Vector2(vertex.x / townGroundTextureSize, vertex.z / townGroundTextureSize);
    const mesh = MeshBuilder.CreateRibbon(name, { pathArray: [left, right], uvs: [...left, ...right].map(toUv) }, scene);
    mesh.material = AssetManager.roadMaterial;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    return mesh;
}
