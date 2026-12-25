import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { EnemyAttackKind, EnemyAttackPresentation } from '../../gameplay/enemies/enemy-presentation.interface';
import type { Position } from '../../math/position';
import { groundMarkAlphaIndex } from '../world/soft-edge';

const markColor = new Color3(1, 0.08, 0.05);
/** Above the highest road. */
export const markHeight = 1.2;

// Opacities go from 0 to 1, sizes are world units.
const snipeLine = { width: 2.2, lockedWidth: 4, opacity: 0.4, lockedOpacity: 0.95 };
const chargeLane = { opacity: 0.3, lockedOpacity: 0.55 };
/** Opacity of the part of the lane that is not filled yet, as a ratio of the filled part. */
const emptyLaneRatio = 0.35;
const leapDisc = { startOpacity: 0.15, endOpacity: 0.45 };
/** Radii are ratios of the radius of the enemy. */
const burstRing = { startRadius: 1.2, endRadius: 2.6, startOpacity: 0.35, endOpacity: 0.85, thickness: 0.09 };
/** Two circles, one in the other, wider than the single one. */
const salvoRing = { ...burstRing, startRadius: 1.6, endRadius: 3.6, innerRatio: 0.7 };

const circleSegments = 40;
const materialByScene = new WeakMap<Scene, StandardMaterial>();

/** The material of every mark. The scene owns it, and the opacity of a mark is the visibility of its mesh. */
function getMarkMaterial(scene: Scene): StandardMaterial {
    const existingMaterial = materialByScene.get(scene);
    if (existingMaterial) {
        return existingMaterial;
    }
    const material = new StandardMaterial('telegraph-material', scene);
    material.disableLighting = true;
    material.emissiveColor = markColor;
    material.backFaceCulling = false;
    materialByScene.set(scene, material);
    return material;
}

/** A flat mark, over the ground and under everything else. Rays of shots and sight ignore the prefix of its name. */
export function createMarkMesh(name: string, scene: Scene, shape: VertexData, isUpdatable = false): Mesh {
    const mesh = new Mesh(`noproj-telegraph-${name}`, scene);
    shape.applyToMesh(mesh, isUpdatable);
    mesh.material = getMarkMaterial(scene);
    mesh.alphaIndex = groundMarkAlphaIndex;
    mesh.isPickable = false;
    return mesh;
}

/** A flat circle, open up to its inner radius. */
export function createCircleShape(innerRadius: number, outerRadius = 1): VertexData {
    const positions: number[] = [];
    const indices: number[] = [];
    for (let segment = 0; segment < circleSegments; segment++) {
        const angle = 2 * Math.PI * segment / circleSegments;
        const [x, z] = [Math.sin(angle), Math.cos(angle)];
        positions.push(x * innerRadius, 0, z * innerRadius, x * outerRadius, 0, z * outerRadius);
        const inner = segment * 2;
        const nextInner = (segment + 1) % circleSegments * 2;
        indices.push(inner, inner + 1, nextInner + 1, inner, nextInner + 1, nextInner);
    }
    return createFlatShape(positions, indices);
}

function createFlatShape(positions: number[] | Float32Array, indices: number[]): VertexData {
    const shape = new VertexData();
    shape.positions = positions;
    shape.indices = indices;
    shape.normals = Array.from({ length: positions.length / 3 }, () => [0, 1, 0]).flat();
    return shape;
}

type MarkedAttack = Exclude<EnemyAttackKind, 'shot' | 'fan'>;

function isMarked(kind: EnemyAttackKind): kind is MarkedAttack {
    return kind !== 'shot' && kind !== 'fan';
}

/**
 * The mark on the ground that announces the attack of one enemy, during its windup only.
 * The mesh of each kind of attack is created the first time, then hidden and shown again.
 */
export class TelegraphView {
    private readonly meshes = new Map<MarkedAttack, Mesh>();
    /** Ends of the two parts of a lane, in lengths of the lane. */
    private readonly lanePositions = new Float32Array(8 * 3);

    constructor(private readonly name: string, private readonly scene: Scene) {}

    present(attack: EnemyAttackPresentation | null, position: Position, radius: number) {
        if (attack?.phase !== 'windup' || !isMarked(attack.kind)) {
            this.hide();
            return;
        }
        const mesh = this.getMesh(attack.kind);
        mesh.isVisible = true;
        mesh.position.set(position.x, markHeight, position.z);
        const { progress, direction, isDirectionLocked, length } = attack;
        switch (attack.kind) {
            case 'snipe':
                mesh.rotation.y = direction;
                mesh.scaling.set(isDirectionLocked ? snipeLine.lockedWidth : snipeLine.width, 1, length);
                mesh.visibility = isDirectionLocked ? snipeLine.lockedOpacity : snipeLine.opacity;
                break;
            case 'charge':
                mesh.rotation.y = direction;
                // The front of the body goes further than its center.
                mesh.scaling.set(radius * 2, 1, length + radius);
                mesh.visibility = isDirectionLocked ? chargeLane.lockedOpacity : chargeLane.opacity;
                this.fillLane(mesh, progress);
                break;
            case 'leap':
                mesh.position.x += Math.sin(direction) * length;
                mesh.position.z += Math.cos(direction) * length;
                mesh.scaling.set(radius, 1, radius);
                mesh.visibility = leapDisc.startOpacity + (leapDisc.endOpacity - leapDisc.startOpacity) * progress;
                break;
            case 'ring':
            case 'salvo': {
                const { startRadius, endRadius, startOpacity, endOpacity } = attack.kind === 'salvo' ? salvoRing : burstRing;
                const size = radius * (startRadius + (endRadius - startRadius) * progress);
                mesh.scaling.set(size, 1, size);
                mesh.visibility = startOpacity + (endOpacity - startOpacity) * progress;
                break;
            }
        }
    }

    hide() {
        this.meshes.forEach(mesh => mesh.isVisible = false);
    }

    dispose() {
        this.meshes.forEach(mesh => mesh.dispose());
        this.meshes.clear();
    }

    private getMesh(kind: MarkedAttack): Mesh {
        const existingMesh = this.meshes.get(kind);
        if (existingMesh) {
            return existingMesh;
        }
        const mesh = createMarkMesh(this.name, this.scene, this.createShape(kind), kind === 'charge');
        mesh.hasVertexAlpha = kind === 'charge';
        this.meshes.set(kind, mesh);
        return mesh;
    }

    private createShape(kind: MarkedAttack): VertexData {
        switch (kind) {
            case 'snipe':
                return createFlatShape([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1], [0, 1, 2, 0, 2, 3]);
            case 'charge': {
                this.setLaneFill(0);
                const lane = createFlatShape(this.lanePositions, [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
                lane.colors = [1, emptyLaneRatio].flatMap(opacity => Array.from({ length: 4 }, () => [1, 1, 1, opacity]).flat());
                return lane;
            }
            case 'leap':
                return createCircleShape(0);
            case 'ring':
                return createCircleShape(1 - burstRing.thickness);
            case 'salvo': {
                const { innerRatio, thickness } = salvoRing;
                return createCircleShape(1 - thickness).merge(createCircleShape(innerRatio - thickness, innerRatio));
            }
        }
    }

    /** Fills the lane from the enemy to its end as the attack gets ready. */
    private fillLane(mesh: Mesh, ratio: number) {
        this.setLaneFill(ratio);
        mesh.updateVerticesData(VertexBuffer.PositionKind, this.lanePositions);
    }

    private setLaneFill(ratio: number) {
        this.setLanePart(0, 0, ratio);
        this.setLanePart(1, ratio, 1);
    }

    private setLanePart(part: number, start: number, end: number) {
        const { lanePositions } = this;
        for (let corner = 0; corner < 4; corner++) {
            const offset = (part * 4 + corner) * 3;
            lanePositions[offset] = corner === 0 || corner === 3 ? -0.5 : 0.5;
            lanePositions[offset + 2] = corner < 2 ? start : end;
        }
    }
}
