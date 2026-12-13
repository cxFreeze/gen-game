import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Observer } from '@babylonjs/core/Misc/observable.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Nullable } from '@babylonjs/core/types.js';
import { hitFlashKind } from './hit-flash-plugin';

const flashDuration = 0.22;

/** Flashes the character red on health loss; the mesh must come from a source prepared with HitFlashPlugin.enable. */
export class CharacterDamageEffect {
    private readonly scene;
    private renderObserver: Nullable<Observer<Scene>> = null;
    private elapsed = 0;

    constructor(private readonly mesh: AbstractMesh) {
        this.scene = mesh.getScene();
    }

    play() {
        if (this.mesh.instancedBuffers?.[hitFlashKind] === undefined) {
            return;
        }
        this.elapsed = 0;
        this.setStrength(1);
        this.renderObserver ??= this.scene.onBeforeRenderObservable.add(() => {
            this.elapsed += this.scene.getEngine().getDeltaTime() / 1000;
            const progress = Math.min(1, this.elapsed / flashDuration);
            this.setStrength((1 - progress) * (1 - progress));
            if (progress >= 1) {
                this.stop();
            }
        });
    }

    private setStrength(value: number) {
        this.mesh.instancedBuffers[hitFlashKind] = value;
    }

    private stop() {
        this.scene.onBeforeRenderObservable.remove(this.renderObserver);
        this.renderObserver = null;
    }

    dispose() {
        this.stop();
    }
}
