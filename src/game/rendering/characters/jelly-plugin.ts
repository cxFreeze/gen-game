import type { Material } from '@babylonjs/core/Materials/material.js';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import { Vector4 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';

/**
 * Per-instance attribute: how far the top of the model leans sideways (x) and forward (y), in model units,
 * then the inverse of the height of the model.
 */
export const jellyKind = 'jelly';
const pluginName = 'Jelly';

/**
 * Bends a model like jelly: its base stays where it is and the rest leans, more and more toward the top.
 * Scaling and rotating a mesh keep it rigid; this is what makes a body look soft.
 */
export class JellyPlugin extends MaterialPluginBase {
    constructor(material: Material) {
        super(material, pluginName, 201, { JELLY: false });
        this._enable(true);
    }

    /** Registers the per-instance attribute on a source mesh and attaches the plugin to its materials. Call before creating instances. */
    static enable(mesh: Mesh) {
        if (mesh.instancedBuffers?.[jellyKind] === undefined) {
            mesh.registerInstancedBuffer(jellyKind, 4);
            const height = mesh.getBoundingInfo().boundingBox.maximum.y;
            mesh.instancedBuffers[jellyKind] = new Vector4(0, 0, height > 0 ? 1 / height : 0, 0);
        }
        const material = mesh.material;
        const materials = material instanceof MultiMaterial ? material.subMaterials : [material];
        for (const subMaterial of materials) {
            if (subMaterial && !subMaterial.pluginManager?.getPlugin(pluginName)) {
                new JellyPlugin(subMaterial);
            }
        }
    }

    override getClassName() {
        return 'JellyPlugin';
    }

    override isCompatible(shaderLanguage: ShaderLanguage) {
        return shaderLanguage === ShaderLanguage.GLSL;
    }

    override prepareDefines(defines: MaterialDefines, _scene: unknown, mesh: AbstractMesh) {
        defines['JELLY'] = mesh.isVerticesDataPresent(jellyKind);
    }

    override getAttributes(attributes: string[], _scene: unknown, mesh: AbstractMesh) {
        if (mesh.isVerticesDataPresent(jellyKind)) {
            attributes.push(jellyKind);
        }
    }

    override getCustomCode(shaderType: string): Record<string, string> | null {
        if (shaderType !== 'vertex') {
            return null;
        }
        return {
            CUSTOM_VERTEX_DEFINITIONS: `#ifdef JELLY\nattribute vec4 ${jellyKind};\n#endif`,
            // The square keeps the base still and bends the body instead of shearing it.
            CUSTOM_VERTEX_UPDATE_POSITION: `#ifdef JELLY\nfloat jellyHeight = max(0.0, positionUpdated.y * ${jellyKind}.z);\n`
                + `positionUpdated.xz += ${jellyKind}.xy * jellyHeight * jellyHeight;\n#endif`,
        };
    }
}
