import { DOCUMENT, inject, Service, signal } from '@angular/core';
import { readStoredObject, writeStoredObject } from '../save/local-storage';
import { en, type TranslationKey, type Translations } from './translations/en';
import { fr } from './translations/fr';

export type Language = 'en' | 'fr';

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

    /** Reads the language signal, so a template using it follows language changes. */
    t(key: TranslationKey, params: Readonly<Record<string, string | number>> = {}) {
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
