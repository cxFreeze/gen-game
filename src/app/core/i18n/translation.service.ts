import { DOCUMENT, inject, Service, signal } from '@angular/core';
import { readStoredObject, writeStoredObject } from '../save/local-storage';
import { en, type TranslationKey, type Translations } from './translations/en';
import { fr } from './translations/fr';

export type Language = 'en' | 'fr';

export interface TextPart {
    readonly text: string;
    /** For a keyword: the text that explains it. */
    readonly explanation: TranslationKey | null;
}

type TextParams = Readonly<Record<string, string | number>>;

/** `[id:words]` */
const keywordPattern = /\[([\w-]+):([^\]]+)\]/g;

function isTranslationKey(key: string): key is TranslationKey {
    return Object.hasOwn(en, key);
}

const settingsKey = 'gen-game.settings';
const dictionaries: Readonly<Record<Language, Translations>> = { en, fr };

/** Owns the current language and every displayed text. */
@Service()
export class TranslationService {
    private readonly document = inject(DOCUMENT);
    private readonly currentLanguage = signal<Language>(this.getInitialLanguage());

    readonly language = this.currentLanguage.asReadonly();
    /** Each language is named in its own language. */
    readonly languages: ReadonlyArray<{ readonly code: Language, readonly name: string }> = [
        { code: 'en', name: 'English' },
        { code: 'fr', name: 'Français' },
    ];

    constructor() {
        this.document.documentElement.lang = this.language();
    }

    setLanguage(language: Language) {
        this.currentLanguage.set(language);
        this.document.documentElement.lang = language;
        writeStoredObject(settingsKey, { ...readStoredObject(settingsKey), language });
    }

    /** Reads the language signal, so a template using it follows language changes. Keywords are left as plain words. */
    t(key: TranslationKey, params: TextParams = {}) {
        return this.getText(key, params).replace(keywordPattern, '$2');
    }

    /** The same text, cut around its keywords. */
    getParts(key: TranslationKey, params: TextParams = {}): TextPart[] {
        const text = this.getText(key, params);
        const parts: TextPart[] = [];
        let end = 0;
        for (const { 0: mark, 1: id, 2: words, index } of text.matchAll(keywordPattern)) {
            const explanation = `keyword.${id}`;
            parts.push(
                { text: text.slice(end, index), explanation: null },
                { text: words, explanation: isTranslationKey(explanation) ? explanation : null },
            );
            end = index + mark.length;
        }
        parts.push({ text: text.slice(end), explanation: null });
        return parts.filter(part => part.text !== '');
    }

    private getText(key: TranslationKey, params: TextParams) {
        return dictionaries[this.language()][key]
            .replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder));
    }

    private getInitialLanguage(): Language {
        const language = readStoredObject(settingsKey)?.['language'];
        if (language === 'en' || language === 'fr') {
            return language;
        }
        return this.document.defaultView?.navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';
    }
}
