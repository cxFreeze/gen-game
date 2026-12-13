import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import '@babylonjs/core/Materials/standardMaterial.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { loadTypeScript } from './load-typescript.mjs';

function createView(t, isRightHanded = true) {
    const engine = new NullEngine({ renderWidth: 800, renderHeight: 600 });
    const scene = new Scene(engine);
    scene.useRightHandedSystem = isRightHanded;
    const camera = new UniversalCamera('camera', new Vector3(0, 40, -60), scene);
    camera.setTarget(Vector3.Zero());
    scene.activeCamera = camera;
    const source = MeshBuilder.CreateBox('enemy-source', { width: 2, height: 6, depth: 3 }, scene);
    source.material = scene.defaultMaterial;
    source.isVisible = false;
    const mesh = source.createInstance('enemy');
    mesh.position.y = 9;
    mesh.scaling.set(2, 3, 4);
    mesh.rotation.y = Math.PI / 3;
    const sibling = source.createInstance('other-enemy');
    sibling.position.x = 30;
    const { CharacterView } = loadTypeScript('../src/game/rendering/characters/character-view.ts', {
        '../../runtime/game-runtime': { GameRuntime: { scene } },
        '../animation/assets-utils': { AssetUtils: { rotateMeshY() {} } },
    });
    const view = new CharacterView(mesh, { removeCharacter() {} });
    t.after(() => {
        view.dispose();
        scene.dispose();
        engine.dispose();
    });
    const step = seconds => {
        scene.getAnimationRatio = () => seconds * 60;
        scene.onBeforeRenderObservable.notifyObservers(scene);
        for (const particles of [...scene.particleSystems]) {
            particles.preWarmStepOffset = seconds * 60;
            particles.animate(true);
        }
        scene.onAfterRenderObservable.notifyObservers(scene);
    };
    const getBar = () => scene.getMeshByName('enemy-health-bar');
    return { engine, scene, camera, source, mesh, sibling, view, step, getBar };
}

const innerWidth = 68;
const healthColor = [0.8, 0.35, 0.35];
const damageColor = [0.7, 0.8, 0.8];

/** Splits the bar into its colored rectangles, in bar-local pixels. */
function getRects(bar) {
    const positions = bar.getVerticesData(VertexBuffer.PositionKind);
    const colors = bar.getVerticesData(VertexBuffer.ColorKind);
    const rects = [];
    for (let vertex = 0; vertex < positions.length / 3; vertex += 4) {
        const xs = [0, 1, 2, 3].map(corner => positions[(vertex + corner) * 3]);
        const ys = [0, 1, 2, 3].map(corner => positions[(vertex + corner) * 3 + 1]);
        const color = [0, 1, 2].map(channel => colors[vertex * 4 + channel]);
        rects.push({ left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys), color });
    }
    return rects;
}

function hasColor(rect, color) {
    return rect.color.every((channel, index) => Math.abs(channel - color[index]) < 1e-6);
}

/** Visible health and damage-trail ratios, measured from the colored areas. */
function getFill(bar) {
    const rects = getRects(bar);
    const left = Math.min(...rects.map(rect => rect.left)) + 1;
    const width = color => rects.filter(rect => hasColor(rect, color)).reduce((sum, rect) => sum + rect.right - rect.left, 0);
    const health = width(healthColor) / innerWidth;
    const trailRects = rects.filter(rect => hasColor(rect, damageColor) && rect.right > rect.left);
    const damage = trailRects.length ? (Math.max(...trailRects.map(rect => rect.right)) - left) / innerWidth : health;
    return { health: Math.round(health * 1e5) / 1e5, damage: Math.round(damage * 1e5) / 1e5 };
}

function getProjectedWidth(mesh, camera, engine) {
    const transform = camera.getViewMatrix().multiply(camera.getProjectionMatrix());
    const viewport = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    mesh.computeWorldMatrix(true);
    const halfWidth = mesh.getBoundingInfo().boundingBox.extendSize.x;
    const left = Vector3.TransformCoordinates(new Vector3(-halfWidth, 0, 0), mesh.getWorldMatrix());
    const right = Vector3.TransformCoordinates(new Vector3(halfWidth, 0, 0), mesh.getWorldMatrix());
    const projectedLeft = Vector3.Project(left, Matrix.Identity(), transform, viewport);
    const projectedRight = Vector3.Project(right, Matrix.Identity(), transform, viewport);
    assert.ok(projectedRight.x > projectedLeft.x, 'The bar must decrease from right to left on screen');
    assert.ok(Math.abs(projectedLeft.y - projectedRight.y) < 0.001, 'The bar must stay horizontal on screen');
    return Vector3.Distance(projectedLeft, projectedRight);
}

test('floating health bar follows model bounds and keeps its screen size across camera changes', t => {
    const { engine, camera, source, mesh, sibling, view, step, getBar } = createView(t);
    const accessory = MeshBuilder.CreateBox('accessory', { size: 2 }, mesh.getScene());
    accessory.parent = mesh;
    accessory.position.y = 5;
    assert.equal(getBar(), null, 'Undamaged enemies must not have a bar');
    view.showDamage(100, 60, 100);
    const background = getBar();
    const bounds = mesh.getHierarchyBoundingVectors();
    assert.ok(background.position.y > bounds.max.y, 'The bar must sit above every visible part of the model');
    assert.ok(Math.abs(getProjectedWidth(background, camera, engine) - 70) < 0.001);
    assert.equal(background.parent, null, 'Character scaling and rotation must not deform the bar');
    assert.equal(background.isPickable, false);
    assert.equal(background.checkCollisions, false);
    assert.equal(background.material.disableLighting, true);
    assert.equal(mesh.sourceMesh, source);
    assert.equal(sibling.sourceMesh, source);
    assert.equal(mesh.material, sibling.material, 'Health bars must not alter shared character materials');
    assert.equal(mesh.getScene().getMeshByName('other-enemy-health-bar'), null);

    const oldPosition = background.position.clone();
    mesh.position.x += 10;
    step(0);
    assert.ok(Math.abs(background.position.x - oldPosition.x - 10) < 0.001);
    camera.position.scaleInPlace(2);
    step(0);
    assert.ok(Math.abs(getProjectedWidth(background, camera, engine) - 70) < 0.001);

    camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    camera.orthoLeft = -100;
    camera.orthoRight = 100;
    camera.orthoTop = 75;
    camera.orthoBottom = -75;
    step(0);
    assert.ok(Math.abs(getProjectedWidth(background, camera, engine) - 70) < 0.001);
});

test('bar parts never overlap, so they cannot z-fight, whatever the health values', t => {
    const { scene, view, step, getBar } = createView(t);
    view.showDamage(100, 60, 100);
    const sceneMeshCount = scene.meshes.length;
    for (const [seconds, nextHit] of [[0, null], [0.05, null], [0.1, [60, 20]], [0.05, null], [0.2, [20, 0]], [0.1, null], [0.5, null]]) {
        if (nextHit) {
            view.showDamage(nextHit[0], nextHit[1], 100);
        }
        step(seconds);
        assert.equal(scene.meshes.length, sceneMeshCount, 'The bar must stay a single mesh');
        const rects = getRects(getBar());
        for (const [index, rect] of rects.entries()) {
            assert.ok(rect.right >= rect.left && rect.top >= rect.bottom);
            for (const other of rects.slice(index + 1)) {
                const overlapWidth = Math.min(rect.right, other.right) - Math.max(rect.left, other.left);
                const overlapHeight = Math.min(rect.top, other.top) - Math.max(rect.bottom, other.bottom);
                assert.ok(overlapWidth <= 1e-6 || overlapHeight <= 1e-6, 'Two parts of the bar must not cover the same pixels');
            }
        }
    }
    assert.deepEqual(getFill(getBar()), { health: 0, damage: 0 });
});

test('health decreases smoothly while a delayed trail shows the previous value, then expires after ten seconds', t => {
    const { scene, view, step, getBar } = createView(t);
    const meshCount = scene.meshes.length;
    const materialCount = scene.materials.length;
    view.showDamage(100, 60, 100);
    const bar = getBar();
    const material = bar.material;
    assert.deepEqual(getFill(bar), { health: 1, damage: 1 });
    step(0.08);
    assert.ok(getFill(bar).health > 0.6 && getFill(bar).health < 1);
    assert.equal(getFill(bar).damage, 1, 'Previous health must remain readable before the trail starts shrinking');
    step(0.12);
    assert.equal(getFill(bar).health, 0.6);
    assert.ok(getFill(bar).damage > 0.6 && getFill(bar).damage < 1);
    step(0.28);
    assert.equal(getFill(bar).damage, 0.6);
    step(9.519);
    assert.ok(getBar());
    step(0.002);
    assert.equal(getBar(), null);
    assert.equal(scene.meshes.length, meshCount);
    assert.equal(scene.materials.length, materialCount + 1, 'The shared material remains available until scene disposal');
    assert.equal(scene.onBeforeRenderObservable.hasObservers(), false);
    view.showDamage(60, 50, 100);
    assert.equal(getFill(getBar()).health, 0.6, 'A later hit starts from current health, not full health');
    assert.equal(getBar().material, material, 'A recreated bar must reuse the shared material');
    assert.equal(scene.materials.length, materialCount + 1);
});

test('successive hits reuse the bar, continue its animation and restart its visibility using render time', t => {
    const { scene, view, step, getBar } = createView(t);
    view.showDamage(100, 60, 100);
    const background = getBar();
    step(0.25);
    const damageRatio = getFill(background).damage;
    const observerCount = scene.onBeforeRenderObservable.observers.length;
    view.showDamage(60, 40, 100);
    assert.equal(getBar(), background);
    assert.equal(getFill(background).health, 0.6);
    assert.equal(getFill(background).damage, damageRatio, 'Another hit must not jump the trail back to full health');
    assert.equal(scene.onBeforeRenderObservable.observers.length, observerCount, 'Another hit must reuse the existing per-frame updates');
    for (let frame = 0; frame < 120; frame++) {
        step(0);
    }
    assert.equal(getFill(background).damage, damageRatio, 'Without render time, pauses must not advance the animation');
    step(9.8);
    assert.equal(getBar(), background, 'Visibility must restart from the most recent hit');
    assert.equal(getFill(background).health, 0.4);
    step(0.201);
    assert.equal(getBar(), null);
});

test('character death and disposal release health bar meshes and observers while preserving shared materials', t => {
    for (const shouldDie of [false, true]) {
        const { scene, view, mesh, step, getBar } = createView(t);
        const materialCount = scene.materials.length;
        view.showDamage(100, 75, 100);
        if (shouldDie) {
            view.showDeath();
        }
        else {
            view.dispose();
            view.dispose();
        }
        assert.equal(getBar(), null);
        assert.equal(scene.materials.length, materialCount + 1);
        if (!shouldDie) {
            assert.equal(scene.onBeforeRenderObservable.hasObservers(), false, 'Disposal must release every per-frame update');
        }
        view.showDamage(75, 50, 100);
        step(0.1);
        assert.equal(getBar(), null, 'Dead or disposed characters must not recreate a bar');
        assert.equal(mesh.isDisposed(), !shouldDie);
    }
});

test('bars share materials within a scene and release them only with their owning scene', t => {
    const { scene, sibling, view, getBar } = createView(t);
    const otherView = new view.constructor(sibling, { removeCharacter() {} });
    const otherScene = new Scene(scene.getEngine());
    const otherMesh = MeshBuilder.CreateBox('other-scene-enemy', {}, otherScene);
    const otherSceneView = new view.constructor(otherMesh, { removeCharacter() {} });
    t.after(() => {
        otherView.dispose();
        otherSceneView.dispose();
        otherScene.dispose();
    });
    view.showDamage(100, 60, 100);
    const materialCount = scene.materials.length;
    otherView.showDamage(100, 80, 100);
    otherSceneView.showDamage(100, 90, 100);
    let disposedMaterialCount = 0;
    const material = getBar().material;
    const otherBar = scene.getMeshByName('other-enemy-health-bar');
    const otherSceneBar = otherScene.getMeshByName('other-scene-enemy-health-bar');
    assert.equal(otherBar.material, material);
    assert.notEqual(otherSceneBar.material, material, 'Different scenes must own distinct materials');
    assert.equal(otherSceneBar.material.getScene(), otherScene);
    material.onDisposeObservable.add(() => disposedMaterialCount++);
    assert.equal(scene.materials.length, materialCount);
    view.dispose();
    assert.equal(disposedMaterialCount, 0, 'Disposing one bar must preserve the materials used by another');
    otherView.dispose();
    assert.equal(disposedMaterialCount, 0, 'Materials must survive the last bar for later reuse');
    otherScene.dispose();
    assert.equal(disposedMaterialCount, 0, 'Disposing another scene must not affect shared materials');
    scene.dispose();
    assert.equal(disposedMaterialCount, 1);
});
