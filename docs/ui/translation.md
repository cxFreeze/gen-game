# Translation

The game is available in English (`en`, the reference) and French (`fr`). Every displayed text, `aria-label` included, goes through `TranslationService` (`src/app/core/i18n/translation.service.ts`).

## Usage

```ts
protected readonly i18n = inject(TranslationService);
```

```html
{{ i18n.t('menu.play') }}
{{ i18n.t('debug.fps', { fps: fps() }) }}
```

- `t(key, params?)` replaces each `{name}` of the text with `params.name`. A missing parameter leaves the placeholder visible.
- `t` reads the `language` signal, so templates, host bindings, and `computed` follow language changes. Do not store its result in a plain field.
- A dialog label that must follow the language is passed as a function: `ariaLabel: () => this.i18n.t('pause.title')`.

## Dictionaries

`translations/en.ts` defines the keys. `translations/fr.ts` has the type `Translations`, derived from `en`: a missing or unknown key is a compile error. A test also checks that both languages use the same parameters.

To add a text, add its key to both files. Keys are flat, prefixed by area (`menu.`, `controls.`, `hud.`, `item.`, `keyword.`, `run.`, `shop.`, `stats.`, `upgrade.`, `npc.`, `dialogue.`, `debug.`), and sorted.

## Keywords

A term of the game can carry its explanation. Mark it in the text of both dictionaries with `[id:words]`, and write the explanation under `keyword.<id>`:

```ts
'item.hollow-points.effect': '+20% [critical-hit:critical hit] chance',
'keyword.critical-hit': 'A critical hit deals double damage',
```

- `<gg-keyword-text [key]="…" />` (`src/app/shared/keyword-text/`) underlines the marked words and explains them in a tooltip. The item panel, the armory and the statistics of the character use it.
- `t` gives the same text with plain words, for the tooltips and the labels. `getParts` gives the text cut around its keywords.
- A new keyword needs no code: only the marks and its explanation. A test checks that both languages mark the same keywords, and that each one is explained.
- A text shown with `{{ i18n.t(…) }}` has no tooltip: use the component where the explanation is needed.

## Writing rules

- Never speak directly to the player: labels (`Roll — Space`), not sentences (`Press Space to roll`).
- NPCs are the exception: they speak to the duck, inside the fiction. Their texts are the `dialogue.` keys of the two dictionaries.
- `src/game/` contains no displayed text. It publishes identifiers, and Angular chooses the text.
- The keys are read by position on the keyboard: `controls.move` says W A S D in English and Z Q S D, their place on a French keyboard, in French.
- The technical detail of a loading failure (an error message from the browser or an asset) is the one text shown untranslated, under a translated sentence.

## Language choice

1. The language saved in `localStorage`, key `gen-game.settings`: `{ "language": "fr" }`.
2. Otherwise the browser language: `fr*` gives French, anything else English.

`LanguageSelectorComponent` (main menu and pause menu) calls `setLanguage`, which saves the choice. `<html lang>` always matches the current language.

## Fonts

`StayPixel` (titles, dialogue box, NPC labels and shops) has the French accented letters. Its digits come from the other font, through a second `@font-face` rule in `style.scss`. `VTCGoblinHand` (everything else) has none of them: the browser draws those letters with the fallback sans-serif font.
