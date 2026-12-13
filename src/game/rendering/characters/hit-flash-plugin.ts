import type { Material } from '@babylonjs/core/Materials/material.js';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';

/** Per-instance attribute holding the hit flash strength, from 0 (none) to 1 (fully red). */
export const hitFlashKind = 'hitFlash';
const pluginName = 'HitFlash';

/** Blends the final pixel color toward red using a per-instance strength, so instances sharing a material flash independently. */
export class HitFlashPlugin extends MaterialPluginBase {
    constructor(material: Material) {
        super(material, pluginName, 200, { HITFLASH: false });
        this._enable(true);
    }

    /** Registers the per-instance attribute on a source mesh and attaches the plugin to its materials. Call before creating instances. */
    static enable(mesh: Mesh) {
        if (mesh.instancedBuffers?.[hitFlashKind] === undefined) {
            mesh.registerInstancedBuffer(hitFlashKind, 1);
            mesh.instancedBuffers[hitFlashKind] = 0;
        }
        const material = mesh.material;
        const materials = material instanceof MultiMaterial ? material.subMaterials : [material];
        for (const subMaterial of materials) {
            if (subMaterial && !subMaterial.pluginManager?.getPlugin(pluginName)) {
                new HitFlashPlugin(subMaterial);
            }
        }
    }

    override getClassName() {
        return 'HitFlashPlugin';
    }

    override isCompatible(shaderLanguage: ShaderLanguage) {
        return shaderLanguage === ShaderLanguage.GLSL;
    }

    override prepareDefines(defines: MaterialDefines, _scene: unknown, mesh: AbstractMesh) {
        defines['HITFLASH'] = mesh.isVerticesDataPresent(hitFlashKind);
    }

    override getAttributes(attributes: string[], _scene: unknown, mesh: AbstractMesh) {
        if (mesh.isVerticesDataPresent(hitFlashKind)) {
            attributes.push(hitFlashKind);
        }
    }

    override getCustomCode(shaderType: string): Record<string, string> {
        if (shaderType === 'vertex') {
            return {
                CUSTOM_VERTEX_DEFINITIONS: `#ifdef HITFLASH\nattribute float ${hitFlashKind};\nvarying float vHitFlash;\n#endif`,
                CUSTOM_VERTEX_MAIN_END: `#ifdef HITFLASH\nvHitFlash = ${hitFlashKind};\n#endif`,
            };
        }
        // PBR materials (glTF) output finalColor, standard materials output color.
        const output = this._material.getClassName() === 'StandardMaterial' ? 'color' : 'finalColor';
        return {
            CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef HITFLASH\nvarying float vHitFlash;\n#endif',
            CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `#ifdef HITFLASH\n${output}.rgb = mix(${output}.rgb, vec3(1.0, 0.1, 0.06), vHitFlash * 0.8);\n${output}.a = mix(${output}.a, 1.0, vHitFlash * 0.5);\n#endif`,
        };
    }
}
