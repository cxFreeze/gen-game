import assert from 'node:assert/strict';
import test from 'node:test';
import { computed, signal } from '@angular/core';
import { loadTypeScript } from './load-typescript.mjs';

const { createPlayerProfile } = loadTypeScript('../src/game/gameplay/progression/player-profile.ts');
const toPlain = value => JSON.parse(JSON.stringify(value));
const freshProfile = toPlain(createPlayerProfile());
const saveKey = 'gen-game.save';

function createStorage(entries = {}) {
    const items = new Map(Object.entries(entries));
    return {
        items,
        getItem: key => items.get(key) ?? null,
        setItem: (key, value) => items.set(key, value),
    };
}

/** Each call stands for a new launch of the game. */
function createSaveService(globals) {
    const { SaveService } = loadTypeScript('../src/app/core/save/save.service.ts', {
        '@angular/core': { Service: () => target => target, computed, signal },
        '../game-runtime/game-runtime.service': { createPlayerProfile },
    }, globals);
    return new SaveService();
}

const playedProfile = {
    version: 1,
    crystals: 137,
    upgrades: { vitality: 12, power: 3, haste: 0, 'rapid-fire': 7, agility: 1, fortune: 5 },
    hasSeenIntro: true,
    day: 9,
    victories: 2,
    bestVictoryTimeMs: 1234567,
    totalEnemiesDefeated: 480,
};

test('a saved profile is read back identically on the next launch', () => {
    const localStorage = createStorage();
    assert.deepEqual(toPlain(createSaveService({ localStorage }).profile()), freshProfile);
    createSaveService({ localStorage }).save(playedProfile);
    assert.deepEqual(toPlain(createSaveService({ localStorage }).profile()), playedProfile);
});

test('an unreadable save gives a new profile', () => {
    for (const content of ['', '{"version":1,"crys', 'null', '42', '[]', '{}', '{"version":99,"crystals":10}']) {
        const localStorage = createStorage({ [saveKey]: content });
        assert.deepEqual(toPlain(createSaveService({ localStorage }).profile()), freshProfile, content);
    }
});

test('invalid fields of a save get their starting value without losing the others', () => {
    const damaged = {
        ...playedProfile,
        crystals: -5,
        upgrades: { ...playedProfile.upgrades, vitality: '12', power: 1.5, unknown: 3 },
        hasSeenIntro: 'yes',
        day: 0,
        bestVictoryTimeMs: 'fast',
    };
    const localStorage = createStorage({ [saveKey]: JSON.stringify(damaged) });
    assert.deepEqual(toPlain(createSaveService({ localStorage }).profile()), {
        ...playedProfile,
        crystals: 0,
        upgrades: { ...playedProfile.upgrades, vitality: 0, power: 0 },
        hasSeenIntro: false,
        day: 1,
        bestVictoryTimeMs: null,
    });
});

test('a reset erases the progression but not the language', () => {
    const settings = JSON.stringify({ language: 'fr' });
    const localStorage = createStorage({ 'gen-game.settings': settings, [saveKey]: JSON.stringify(playedProfile) });
    const service = createSaveService({ localStorage });
    assert.equal(service.hasProgress(), true);
    service.reset();
    assert.equal(service.hasProgress(), false);
    assert.deepEqual(toPlain(service.profile()), freshProfile);
    assert.deepEqual(toPlain(createSaveService({ localStorage }).profile()), freshProfile);
    assert.equal(localStorage.items.get('gen-game.settings'), settings);
});

test('any lasting change counts as progress', () => {
    const changes = [{ crystals: 1 }, { day: 2 }, { hasSeenIntro: true }, { victories: 1 }, { upgrades: { ...freshProfile.upgrades, haste: 1 } }];
    for (const change of changes) {
        const service = createSaveService({ localStorage: createStorage() });
        assert.equal(service.hasProgress(), false);
        service.save({ ...freshProfile, ...change });
        assert.equal(service.hasProgress(), true, JSON.stringify(change));
    }
});

test('the game starts without storage and keeps its progression in memory', () => {
    const blockedStorage = {
        getItem() {
            throw new Error('Storage is blocked');
        },
        setItem() {
            throw new Error('Storage is blocked');
        },
    };
    for (const globals of [{}, { localStorage: blockedStorage }]) {
        const service = createSaveService(globals);
        assert.deepEqual(toPlain(service.profile()), freshProfile);
        service.save(playedProfile);
        assert.deepEqual(service.profile(), playedProfile);
    }
});
