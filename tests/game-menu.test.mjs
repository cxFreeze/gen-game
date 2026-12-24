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

/** A menu over fake dialogs; `log` records what happens, in order. */
function createMenu(path, name) {
    const contextToken = {};
    const dialogsToken = {};
    const runtimeToken = {};
    const destroyRefToken = {};
    const log = [];
    const confirmations = [];
    const instances = new Map([
        [contextToken, { close: () => log.push('close') }],
        [runtimeToken, { hud: signal({ items: [] }), runState: signal({ status: 'dead', summary: null }) }],
        [destroyRefToken, { onDestroy: () => () => {} }],
        [dialogsToken, {
            open(_component, _position, options) {
                const confirmation = { options, outputs: { confirmed: output() }, close() {} };
                confirmations.push(confirmation);
                return confirmation;
            },
        }],
    ]);
    const module = loadTypeScript(`../src/app/features/gameplay/${path}`, {
        '@angular/core': { Component: component, computed, output, DestroyRef: destroyRefToken, inject: token => instances.get(token) },
        '../../../core/game-runtime/game-runtime.service': { GameRuntimeService: runtimeToken },
        '../../../core/i18n/translation.service': { TranslationService: class {} },
        '../../../shared/button/button.directive': { ButtonDirective: class {} },
        '../../../shared/confirmation/confirmation.component': { ConfirmationComponent: class {} },
        '../../../shared/language-selector/language-selector.component': { LanguageSelectorComponent: class {} },
        '../../../shared/services/dialog-context': { DialogContext: contextToken },
        '../../../shared/services/dialog.service': { DialogService: dialogsToken },
        '../character-statistics/character-statistics.component': { CharacterStatisticsComponent: class {} },
        '../controls-dialog/controls-dialog.component': { ControlsDialogComponent: class {} },
        '../hud/item-bar/item-bar.component': { ItemBarComponent: class {} },
    });
    const menu = new module[name]();
    for (const action of ['resume', 'abandon', 'backToVillage', 'mainMenu']) {
        menu[action]?.subscribe(() => log.push(action));
    }
    return { menu, log, confirmations };
}

test('each menu action emits before closing its injected dialog', () => {
    const { menu, log } = createMenu('game-menu/game-menu.component.ts', 'GameMenuComponent');
    menu.closeMenu(menu.resume);
    assert.deepEqual(log, ['resume', 'close']);
    for (const action of ['backToVillage', 'mainMenu']) {
        const summary = createMenu('run-summary/run-summary.component.ts', 'RunSummaryComponent');
        summary.menu.leave(summary.menu[action]);
        assert.deepEqual(summary.log, [action, 'close']);
    }
});

test('leaving a run in progress needs a confirmation', () => {
    for (const action of ['abandon', 'mainMenu']) {
        const { menu, log, confirmations } = createMenu('game-menu/game-menu.component.ts', 'GameMenuComponent');
        menu.confirmLeaving(menu[action]);
        assert.deepEqual(log, [], 'Nothing happens before the confirmation');
        confirmations[0].outputs.confirmed.emit();
        assert.deepEqual(log, [action, 'close']);
    }
});

class GameMenuComponent {}
class RunSummaryComponent {}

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
    /** How many times the run had been left before each abandonment. */
    const abandonments = [];
    let cleanup;
    let flush;
    const dependencies = new Map([
        [runtimeToken, {
            hud: signal({ health: 100, maxHealth: 100 }),
            mode: computed(() => isGameOver() ? 'run-over' : isPaused() ? 'paused' : interaction()?.kind ?? 'playing'),
            interaction,
            runState: signal({ status: 'dead', summary: null }),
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
            abandonRun: () => abandonments.push(overlay.replay.emissions + overlay.mainMenu.emissions),
        }],
        [dialogsToken, {
            open(component, position, options) {
                const dialog = {
                    component,
                    position,
                    options,
                    isClosed: false,
                    close() {
                        this.isClosed = true;
                    },
                    outputs: { resume: output(), abandon: output(), backToVillage: output(), mainMenu: output() },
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
        '../game-menu/game-menu.component': { GameMenuComponent },
        '../run-summary/run-summary.component': { RunSummaryComponent },
        '../damage-vignette/damage-vignette.component': { DamageVignetteComponent: class {} },
        '../health-bar/health-bar.component': { HealthBarComponent: class {} },
        '../../debug/debug-panel/debug-panel.component': { DebugPanelComponent: class {} },
    }, { KeyboardEvent: Event });
    const overlay = new GameOverlayComponent();
    return { overlay, isPaused, isGameOver, interaction, commands, openedDialogs, abandonments, flush: () => flush(), destroy: () => cleanup?.() };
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

test('the overlay opens the pause menu and the end screen through the service and cleans up on state changes and destruction', () => {
    const { overlay, isPaused, isGameOver, openedDialogs, flush, destroy } = createOverlay();
    assert.equal(openedDialogs.length, 0);
    isPaused.set(true);
    flush();
    const pauseDialog = openedDialogs[0];
    assert.equal(pauseDialog.position, 'middle');
    assert.equal(pauseDialog.options.closeOnEscape, false);
    assert.equal(pauseDialog.options.ariaLabel(), 'pause.title');
    assert.equal(pauseDialog.component, GameMenuComponent);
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
    const summaryDialog = openedDialogs[2];
    assert.equal(summaryDialog.component, RunSummaryComponent);
    assert.equal(summaryDialog.options.closeOnEscape, false);
    assert.equal(summaryDialog.options.ariaLabel(), 'run.dead.title');
    summaryDialog.outputs.backToVillage.emit();
    summaryDialog.outputs.mainMenu.emit();
    assert.equal(overlay.replay.emissions, 1);
    assert.equal(overlay.mainMenu.emissions, 1);
    overlay.onEscape(new Event('keydown', { cancelable: true }));
    assert.equal(isGameOver(), true);
    destroy();
    assert.equal(summaryDialog.isClosed, true);
});

test('leaving from the pause menu abandons the run first, leaving from the end screen does not', () => {
    const { overlay, isPaused, isGameOver, openedDialogs, abandonments, flush } = createOverlay();
    isPaused.set(true);
    flush();
    openedDialogs[0].outputs.abandon.emit();
    assert.deepEqual([abandonments, overlay.replay.emissions, overlay.mainMenu.emissions], [[0], 1, 0]);
    openedDialogs[0].outputs.mainMenu.emit();
    assert.deepEqual([abandonments, overlay.replay.emissions, overlay.mainMenu.emissions], [[0, 1], 1, 1]);
    isGameOver.set(true);
    flush();
    openedDialogs[1].outputs.backToVillage.emit();
    openedDialogs[1].outputs.mainMenu.emit();
    assert.equal(abandonments.length, 2);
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
