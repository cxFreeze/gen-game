import assert from 'node:assert/strict';
import test from 'node:test';
import { signal } from '@angular/core';
import { loadTypeScript } from './load-typescript.mjs';

const { en } = loadTypeScript('../src/app/core/i18n/translations/en.ts');
const { fr } = loadTypeScript('../src/app/core/i18n/translations/fr.ts');

function createTranslation(browserLanguage, localStorage) {
    const document = { documentElement: { lang: '' }, defaultView: { navigator: { language: browserLanguage } } };
    const { TranslationService } = loadTypeScript('../src/app/core/i18n/translation.service.ts', {
        '@angular/core': { Service: () => target => target, signal, DOCUMENT: {}, inject: () => document },
    }, { localStorage });
    return { service: new TranslationService(), document };
}

test('every text exists in both languages with the same parameters', () => {
    assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
    const getParams = text => (text.match(/\{\w+\}/g) ?? []).sort();
    const getKeywords = text => Array.from(text.matchAll(/\[([^:\]]*)/g), ([, id]) => id).sort();
    for (const [key, text] of Object.entries(en)) {
        assert.ok(text.trim() && fr[key].trim(), `${key} is empty`);
        assert.deepEqual(getParams(fr[key]), getParams(text), key);
        assert.deepEqual(getKeywords(fr[key]), getKeywords(text), `keywords of ${key}`);
        for (const keyword of getKeywords(text)) {
            assert.ok(en[`keyword.${keyword}`], `${key}: ${keyword} is not explained`);
        }
    }
});

test('the language follows the browser until one is chosen, then is remembered', () => {
    const items = new Map();
    const localStorage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
    assert.equal(createTranslation('de-DE', localStorage).service.language(), 'en');
    const { service, document } = createTranslation('fr-CA', localStorage);
    assert.equal(service.t('menu.play'), 'Jouer');
    assert.equal(document.documentElement.lang, 'fr');
    service.setLanguage('en');
    assert.equal(service.t('menu.play'), 'Play');
    assert.equal(service.t('debug.fps', { fps: 60 }), '60 fps');
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(createTranslation('fr-FR', localStorage).service.language(), 'en');
});

test('the keywords of a text are plain words, or parts with their explanation', () => {
    const { service } = createTranslation('en', undefined);
    assert.equal(service.t('item.hollow-points.effect'), '+20% critical hit chance');
    assert.deepEqual(JSON.parse(JSON.stringify(service.getParts('item.hollow-points.effect'))), [
        { text: '+20% ', explanation: null },
        { text: 'critical hit', explanation: 'keyword.critical-hit' },
        { text: ' chance', explanation: null },
    ]);
});

test('languages work without storage', () => {
    const { service } = createTranslation('fr', undefined);
    assert.equal(service.language(), 'fr');
    service.setLanguage('en');
    assert.equal(service.language(), 'en');
});
