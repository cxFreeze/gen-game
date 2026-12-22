import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
import { Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { loadTypeScript } from './load-typescript.mjs';

function createViews(t) {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new UniversalCamera('camera', new Vector3(0, 40, -90), scene);
    camera.setTarget(Vector3.Zero());
    scene.activeCamera = camera;
    const source = MeshBuilder.CreateBox('source', { size: 4 }, scene);
    source.material = new StandardMaterial('enemy-material', scene);
    source.isVisible = false;
    const { HitFlashPlugin, hitFlashKind } = loadTypeScript('../src/game/rendering/characters/hit-flash-plugin.ts');
    HitFlashPlugin.enable(source);
    const { CharacterView } = loadTypeScript('../src/game/rendering/characters/character-view.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
    });
    const view = new CharacterView(source.createInstance('enemy'), { removeCharacter() {} });
    const sibling = new CharacterView(source.createInstance('other-enemy'), { removeCharacter() {} });
    t.after(() => {
        view.dispose();
        sibling.dispose();
        scene.dispose();
        engine.dispose();
    });
    const step = milliseconds => {
        engine.getDeltaTime = () => milliseconds;
        scene.getAnimationRatio = () => milliseconds * 60 / 1000;
        scene.onBeforeRenderObservable.notifyObservers(scene);
    };
    const getColor = characterView => characterView.mesh.instancedBuffers[hitFlashKind];
    /** Strength of the flash, from 0 to 1. */
    const getFlash = characterView => getColor(characterView).a / 0.8;
    return { scene, source, view, sibling, step, getFlash, getColor };
}

test('a hit flashes only the damaged character red, then fades back within a quarter second', t => {
    const { source, view, sibling, step, getFlash, getColor } = createViews(t);
    assert.equal(getFlash(view), 0);
    view.showDamage(100, 75, 100);
    assert.equal(getFlash(view), 1, 'The flash must start at full strength on impact');
    assert.ok(getColor(view).r > 0.9 && getColor(view).g < 0.2, 'The flash is red');
    assert.equal(getFlash(sibling), 0, 'Instances sharing the material must not flash');
    assert.equal(view.mesh.material, source.material, 'The flash must not replace the shared material');
    step(100);
    assert.ok(getFlash(view) > 0 && getFlash(view) < 1, 'The flash must fade gradually');
    step(150);
    assert.equal(getFlash(view), 0);
    view.showDamage(75, 50, 100);
    step(100);
    view.showDamage(50, 40, 100);
    assert.equal(getFlash(view), 1, 'A new hit restarts the flash');
});

test('healing, unchanged health and dead characters do not flash, and disposal stops the flash', t => {
    const { scene, view, step, getFlash } = createViews(t);
    view.showDamage(100, 100, 100);
    view.showDamage(75, 100, 100);
    assert.equal(getFlash(view), 0);
    view.showDamage(10, 0, 100);
    assert.equal(getFlash(view), 1, 'A lethal hit still flashes');
    view.showDeath();
    step(300);
    view.showDamage(10, 0, 100);
    assert.equal(getFlash(view), 0, 'A dying character must not flash again');
    view.dispose();
    assert.equal(scene.onBeforeRenderObservable.hasObservers(), false, 'Disposal must release every per-frame update');
});

test('an enemy keeps the tint of its effect after a flash, and damage over time does not flash', t => {
    const { view, sibling, step, getColor } = createViews(t);
    const tint = new Color4(0, 1, 0, 0.5);
    view.setTint(tint);
    assert.deepEqual(getColor(view).asArray(), [0, 1, 0, 0.5]);
    assert.equal(getColor(sibling).a, 0, 'Instances have their own tint');
    view.showDamage(100, 99, 100, true);
    assert.deepEqual(getColor(view).asArray(), [0, 1, 0, 0.5]);
    view.showDamage(99, 75, 100);
    assert.ok(getColor(view).r > 0.9 && getColor(view).g < 0.2, 'A hit still flashes red');
    step(300);
    assert.deepEqual(getColor(view).asArray(), [0, 1, 0, 0.5]);
    view.setTint(null);
    assert.equal(getColor(view).a, 0);
    assert.equal(tint.a, 0.5, 'The shared tint must not change');
});
