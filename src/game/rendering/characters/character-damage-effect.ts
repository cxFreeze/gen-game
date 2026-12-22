import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { Observer } from '@babylonjs/core/Misc/observable.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Nullable } from '@babylonjs/core/types.js';
import { hitFlashKind } from './hit-flash-plugin';

const flashDuration = 0.22;
/** The alpha is the strength of the color. */
const defaultFlashColor = new Color4(1, 0.1, 0.06, 0.8);
const noTint = new Color4(0, 0, 0, 0);

/**
 * Flashes the character red on health loss, over the lasting tint of an effect if there is one.
 * The mesh must come from a source prepared with HitFlashPlugin.enable.
 */
export class CharacterDamageEffect {
    private readonly scene;
    /** The color given to the shader; undefined for a mesh that is not prepared. */
    private readonly color: Color4 | undefined;
    private renderObserver: Nullable<Observer<Scene>> = null;
    private elapsed = 0;
    private readonly tint = noTint.clone();

    constructor(mesh: AbstractMesh, private readonly flashColor = defaultFlashColor) {
        this.scene = mesh.getScene();
        if (mesh.instancedBuffers?.[hitFlashKind] !== undefined) {
            // A new instance shares the color of its source.
            this.color = noTint.clone();
            mesh.instancedBuffers[hitFlashKind] = this.color;
        }
    }

    play() {
        if (!this.color) {
            return;
        }
        this.elapsed = 0;
        this.show(1);
        this.renderObserver ??= this.scene.onBeforeRenderObservable.add(() => {
            this.elapsed += this.scene.getEngine().getDeltaTime() / 1000;
            const progress = Math.min(1, this.elapsed / flashDuration);
            this.show((1 - progress) * (1 - progress));
            if (progress >= 1) {
                this.stop();
            }
        });
    }

    /** A flash in progress fades to the new tint. */
    setTint(tint: Color4 | null) {
        const next = tint ?? noTint;
        if (next.equals(this.tint)) {
            return;
        }
        // Copied: the color of the caller may keep changing.
        this.tint.copyFrom(next);
        if (!this.renderObserver) {
            this.show(0);
        }
    }

    /** Mixes the flash with the tint. */
    private show(flash: number) {
        const { color, tint, flashColor } = this;
        if (!color) {
            return;
        }
        if (tint.a === 0) {
            // Only the strength fades, never the hue.
            color.set(flashColor.r, flashColor.g, flashColor.b, flashColor.a * flash);
        }
        else {
            Color4.LerpToRef(tint, flashColor, flash, color);
        }
    }

    private stop() {
        this.scene.onBeforeRenderObservable.remove(this.renderObserver);
        this.renderObserver = null;
    }

    dispose() {
        this.stop();
    }
}
