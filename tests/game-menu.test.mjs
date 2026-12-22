import assert from 'node:assert/strict';
import test from 'node:test';
import { computed, signal, untracked } from '@angular/core';
import { loadTypeScript } from './load-typescript.mjs';

const component = () => target => target;
function output() {
    const listeners = new Set();
    return {
        emissions: 0,
        emit() {
            this.emissions++;
            for (const listener of listeners) {
                listener();
            }
        },
        subscribe(listener) {
            listeners.add(listener);
            return { unsubscribe: () => listeners.delete(listener) };
        },
    };
}

function createMenu(dialog) {
    const { GameMenuComponent } = loadTypeScript('../src/app/features/gameplay/game-menu/game-menu.component.ts', {
        '@angular/core': {
            Component: component,
            input: signal,
            output,
            inject: () => dialog,
        },
        '../../../core/i18n/translation.service': { TranslationService: class {} },
        '../../../shared/language-selector/language-selector.component': { LanguageSelectorComponent: class {} },
        '../../../shared/button/button.directive': { ButtonDirective: class {} },
        '../../../shared/services/dialog-context': { DialogContext: class {} },
    });
    return new GameMenuComponent();
}

test('each menu action emits before closing its injected dialog', () => {
    for (const action of ['resume', 'replay', 'mainMenu']) {
        let closeCount = 0;
        const menu = createMenu({ close: () => closeCount++ });
        menu[action].subscribe(() => assert.equal(closeCount, 0));
        menu.closeMenu(menu[action]);
        assert.equal(menu[action].emissions, 1);
        assert.equal(closeCount, 1);
        for (const otherAction of ['resume', 'replay', 'mainMenu'].filter(value => value !== action)) {
            assert.equal(menu[otherAction].emissions, 0);
        }
    }
});

function createOverlay() {
    const runtimeToken = {};
    const sessionToken = {};
    const dialogsToken = {};
    const translationToken = {};
    const isPaused = signal(false);
    const isGameOver = signal(false);
    const interaction = signal(null);
    const commands = [];
    const openedDialogs = [];
    let cleanup;
    let flush;
    const dependencies = new Map([
        [runtimeToken, {
            hud: signal({ health: 100, maxHealth: 100 }),
            mode: computed(() => isGameOver() ? 'run-over' : isPaused() ? 'paused' : interaction()?.kind ?? 'playing'),
            interaction,
            send: command => commands.push(command),
        }],
        [translationToken, { t: key => key }],
        [sessionToken, {
            togglePause: () => {
                if (!isGameOver()) {
                    isPaused.update(value => !value);
                }
            },
            resume: () => isPaused.set(false),
        }],
        [dialogsToken, {
            open(component, position, options) {
                const dialog = {
                    component,
                    position,
                    options,
                    isClosed: false,
                    close() { this.isClosed = true; },
                    outputs: { resume: output(), replay: output(), mainMenu: output() },
                };
                openedDialogs.push(dialog);
                return dialog;
            },
        }],
    ]);
    const { GameOverlayComponent } = loadTypeScript('../src/app/features/gameplay/game-overlay/game-overlay.component.ts', {
        '@angular/core': {
            Component: component,
            computed,
            output,
            untracked,
            inject: token => dependencies.get(token),
            effect(callback) {
                flush = () => {
                    cleanup?.();
                    cleanup = undefined;
                    callback(onCleanup => cleanup = onCleanup);
                };
                flush();
            },
        },
        '../../../core/game-runtime/game-runtime.service': { GameRuntimeService: runtimeToken },
        '../../../core/i18n/translation.service': { TranslationService: translationToken },
        '../../../shared/services/dialog.service': { DialogService: dialogsToken },
        '../game-session.service': { GameSessionService: sessionToken },
        '../game-menu/game-menu.component': { GameMenuComponent: class {} },
        '../damage-vignette/damage-vignette.component': { DamageVignetteComponent: class {} },
        '../health-bar/health-bar.component': { HealthBarComponent: class {} },
        '../../debug/debug-panel/debug-panel.component': { DebugPanelComponent: class {} },
    }, { KeyboardEvent: Event });
    const overlay = new GameOverlayComponent();
    return { overlay, isPaused, isGameOver, interaction, commands, openedDialogs, flush: () => flush(), destroy: () => cleanup?.() };
}

test('Escape toggles pause once per press and prevents native dismissal from toggling it twice', () => {
    const { overlay, isPaused } = createOverlay();
    const escape = repeat => Object.assign(new Event('keydown', { cancelable: true }), { repeat });
    const firstPress = escape(false);
    overlay.onEscape(firstPress);
    assert.equal(isPaused(), true);
    assert.equal(firstPress.defaultPrevented, true);
    const heldPress = escape(true);
    overlay.onEscape(heldPress);
    assert.equal(isPaused(), true);
    assert.equal(heldPress.defaultPrevented, true);
    overlay.onEscape(escape(false));
    assert.equal(isPaused(), false);
    const handledPress = escape(false);
    handledPress.preventDefault();
    overlay.onEscape(handledPress);
    assert.equal(isPaused(), false);
});

test('the overlay opens pause and Game Over through the service and cleans up on state changes and destruction', () => {
    const { overlay, isPaused, isGameOver, openedDialogs, flush, destroy } = createOverlay();
    assert.equal(openedDialogs.length, 0);
    isPaused.set(true);
    flush();
    const pauseDialog = openedDialogs[0];
    assert.equal(pauseDialog.position, 'middle');
    assert.equal(pauseDialog.options.closeOnEscape, false);
    assert.equal(pauseDialog.options.ariaLabel(), 'pause.title');
    assert.equal(pauseDialog.options.inputs.mode, 'pause');
    assert.equal('componentRef' in pauseDialog, false);
    pauseDialog.outputs.resume.emit();
    assert.equal(isPaused(), false);
    flush();
    assert.equal(pauseDialog.isClosed, true);
    assert.equal(openedDialogs.length, 1);

    isPaused.set(true);
    flush();
    isGameOver.set(true);
    flush();
    assert.equal(openedDialogs[1].isClosed, true);
    const gameOverDialog = openedDialogs[2];
    assert.equal(gameOverDialog.options.inputs.mode, 'game-over');
    assert.equal(gameOverDialog.options.ariaLabel(), 'run.gameOver');
    gameOverDialog.outputs.replay.emit();
    gameOverDialog.outputs.mainMenu.emit();
    assert.equal(overlay.replay.emissions, 1);
    assert.equal(overlay.mainMenu.emissions, 1);
    overlay.onEscape(new Event('keydown', { cancelable: true }));
    assert.equal(isGameOver(), true);
    destroy();
    assert.equal(gameOverDialog.isClosed, true);
});

test('Escape leaves a conversation or a shop instead of pausing', () => {
    const { overlay, isPaused, interaction, commands, openedDialogs, flush } = createOverlay();
    const press = () => overlay.onEscape(Object.assign(new Event('keydown', { cancelable: true }), { repeat: false }));
    interaction.set({ kind: 'dialogue' });
    press();
    interaction.set({ kind: 'shop', service: 'armory' });
    flush();
    assert.equal(openedDialogs[0].options.ariaLabel(), 'shop.armory.title');
    press();
    assert.deepEqual(commands.map(({ type }) => type), ['endInteraction', 'endInteraction']);
    assert.equal(isPaused(), false);
    interaction.set(null);
    flush();
    assert.equal(openedDialogs[0].isClosed, true);
    press();
    assert.equal(isPaused(), true);
});
