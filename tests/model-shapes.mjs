import { readFileSync } from 'node:fs';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { loadTypeScript } from './load-typescript.mjs';

const { modelDefinitions } = loadTypeScript('../src/game/rendering/assets/asset-catalog.ts');
const { ZoneType } = loadTypeScript('../src/game/gameplay/world/world-types.ts');
const flatAssets = ['ground', 'plazaGround'];

/** Bounding box of a .glb model, read from its header: some meshes are compressed. */
function readBounds(file) {
    const data = readFileSync(new URL(`../public/3d/${file}`, import.meta.url));
    const gltf = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'));
    const boxes = [];
    const visit = (index, parent) => {
        const { translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1], matrix, mesh, children = [] } = gltf.nodes[index];
        const local = matrix ? Matrix.FromArray(matrix)
            : Matrix.Compose(Vector3.FromArray(scale), Quaternion.FromArray(rotation), Vector3.FromArray(translation));
        const world = local.multiply(parent);
        for (const { attributes } of gltf.meshes[mesh]?.primitives ?? []) {
            boxes.push({ ...gltf.accessors[attributes.POSITION], world });
        }
        children.forEach(child => visit(child, world));
    };
    gltf.scenes[gltf.scene ?? 0].nodes.forEach(node => visit(node, Matrix.Identity()));
    // As in the game, a model made of a single mesh is measured without its node transform.
    const corners = boxes.flatMap(({ min, max, world }) => [0, 1, 2, 3, 4, 5, 6, 7].map(corner => {
        const point = new Vector3(...[0, 1, 2].map(axis => (corner >> axis & 1 ? max : min)[axis]));
        return boxes.length === 1 ? point : Vector3.TransformCoordinates(point, world);
    }));
    const range = axis => [Math.min(...corners.map(point => point[axis])), Math.max(...corners.map(point => point[axis]))];
    return { x: range('x'), y: range('y'), z: range('z') };
}

/** The real sizes of the models that the world is filled with. */
export function createModelShapes() {
    const cache = new Map();
    /** The village and the hamlets are built with the town models, the camps with the forest rocks. */
    const getModels = ({ kind, zone, asset }) => modelDefinitions.filter(({ slot }) => slot.asset === asset
        && (kind === 'biome' || zone === ZoneType.camp ? slot.kind === 'biome' : slot.kind === 'zone'));
    return {
        getVariantCount: asset => Math.max(1, getModels(asset).length),
        getShape(asset, variant) {
            if (flatAssets.includes(asset.asset)) {
                return { minX: -1, maxX: 1, minZ: -1, maxZ: 1, height: 0, isSolid: false };
            }
            const { file, settings } = getModels(asset)[variant];
            if (!cache.has(file)) {
                const { x, y, z } = readBounds(file);
                const { scale } = settings;
                cache.set(file, {
                    minX: x[0] * scale, maxX: x[1] * scale, minZ: z[0] * scale, maxZ: z[1] * scale,
                    height: (y[1] - y[0]) * scale, isSolid: !settings.ignoreCollisions,
                });
            }
            return cache.get(file);
        },
    };
}
