import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { Frustum } from '@babylonjs/core/Maths/math.frustum.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import { GameRuntime } from '../../runtime/game-runtime';

export class LightingManager {
    private sun: DirectionalLight | null = null;
    private readonly sunDirection = new Vector3(0.5, -1, 0.5);
    private readonly sunHeight = 1000;
    /** Distance along z, from the player, of the ground point at the center of the camera view. */
    private readonly viewCenterOffsetZ = 50;
    /** Side of the square area, centered on the camera view, that receives shadows. */
    private readonly shadowAreaSize = 1000;
    private readonly shadowMapSize = 2048;

    private readonly visibleShadowCasters: AbstractMesh[] = [];
    private readonly shadowFrustumPlanes = Frustum.GetPlanes(Matrix.Identity());

    private _shadowGenerator: ShadowGenerator | null = null;
    public get shadowGenerator(): ShadowGenerator {
        if (!this._shadowGenerator) {
            throw new Error('Lighting must be created before accessing the shadow generator');
        }
        return this._shadowGenerator;
    }

    private static instance: LightingManager | undefined;
    static dispose() {
        this.instance = undefined;
    }
    static getInstance(): LightingManager {
        if (!this.instance) {
            this.instance = new LightingManager();
        }
        return this.instance;
    }

    private constructor() {
    }

    public createLightning() {
        const ambiantLight = new HemisphericLight('ambiantLight', new Vector3(0, 10, 0), GameRuntime.scene);
        ambiantLight.intensity = 0.7;

        const sun = new DirectionalLight('sun', this.sunDirection, GameRuntime.scene);
        sun.intensity = 2;
        sun.shadowMaxZ = this.sunHeight * 2;
        // A fixed shadow area following the view instead of one fitted to every loaded caster.
        sun.shadowFrustumSize = this.shadowAreaSize;
        this.sun = sun;
        this.setSunPosition(0, 0);

        const shadowGenerator = new ShadowGenerator(this.shadowMapSize, sun);
        shadowGenerator.usePercentageCloserFiltering = true;
        shadowGenerator.bias = 0.001;
        shadowGenerator.transparencyShadow = true;
        this._shadowGenerator = shadowGenerator;

        // The shadow map does no culling by itself: keep only casters inside the light frustum.
        const shadowMap = shadowGenerator.getShadowMap();
        if (shadowMap) {
            shadowMap.getCustomRenderList = (_layer, renderList, renderListLength) => this.getVisibleShadowCasters(renderList, renderListLength);
        }
    }

    /** Places the sun so that its shadow area is centered on the camera view of the given player position. */
    public setSunPosition(x: number, z: number) {
        const distanceToGround = this.sunHeight / -this.sunDirection.y;
        this.getSun().position.set(
            x - this.sunDirection.x * distanceToGround,
            this.sunHeight,
            z + this.viewCenterOffsetZ - this.sunDirection.z * distanceToGround,
        );
    }

    public toggleShadows() {
        const sun = this.getSun();
        sun.shadowEnabled = !sun.shadowEnabled;
    }

    private getVisibleShadowCasters(renderList: readonly AbstractMesh[] | null, renderListLength: number): AbstractMesh[] | null {
        if (!renderList) {
            return null;
        }
        Frustum.GetPlanesToRef(this.shadowGenerator.getTransformMatrix(), this.shadowFrustumPlanes);
        const casters = this.visibleShadowCasters;
        casters.length = 0;
        for (let index = 0; index < renderListLength; index++) {
            const mesh = renderList[index];
            if (mesh.isInFrustum(this.shadowFrustumPlanes)) {
                casters.push(mesh);
            }
        }
        return casters;
    }

    private getSun(): DirectionalLight {
        if (!this.sun) {
            throw new Error('Lighting must be created before accessing the sun');
        }
        return this.sun;
    }
}
