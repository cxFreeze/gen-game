# NPCs and dialogue

Code in `src/game/gameplay/npcs/`. The game chooses what is said and publishes identifiers; Angular owns the texts and their pages.

## Posts

`npc-definitions.ts`: degrees clockwise on screen from north, and distance from the center of the village.

| NPC | Role | Angle | Distance | Opens |
|---|---|---|---|---|
| Barnaby | Mayor | 180 | 45 | — |
| Ozric | Wizard | −65 | 95 | `upgrades` |
| Berta | Armorer | 60 | 105 | `armory` |
| Fred | Astrologer | −120 | 115 | — |
| Pip | Villager | 24 | 108 | — |
| Rusty | Villager | 160 | 120 | — |

Everyone faces the plaza, except Barnaby, who faces the spot where the player starts. A test checks that nobody stands in a building, against a wall or on a road.

## Talking

- Within 35 units, an NPC turns to the player and the `talk` prompt appears. The interaction key starts the conversation with the closest one, before opening any chest.
- During a conversation or a shop, the runtime suspends the player's commands and the world keeps running.
- After the last page, `continueInteraction` opens the service of the NPC, or ends the conversation. `endInteraction` (Escape) leaves everything at once.

## Who says what

`dialogues.ts` (`DialoguePicker`); its memory lasts for the run.

- **Barnaby**: his introduction, 1.5 s after the loading, as long as `hasSeenIntro` is false. It becomes true when the introduction is read or closed. Afterwards, a random line, or the victory line once `victories` is above 0. Every third conversation of a run repeats the introduction. `barnaby.day` is left out on day 1: the bell has not rung yet.
- **Ozric**: a line, then his shop.
- **Berta**: her offer, then her shop. Once an item is sold, only her closing line, which also replaces the shop right after the purchase.
- **Fred**: a random theory, then `fred.lard` one time in two, and always in the first conversation of a run.
- **Pip, Rusty**: random advice on the enemies and on the world.
- Random lines never repeat twice in a row.

## Adding a line

1. Add its identifier to the list of the NPC in `dialogues.ts`.
2. Add `dialogue.<identifier>` to both dictionaries: a missing text is a compile error. A dialogue of several pages lists its keys in `src/app/features/gameplay/dialogue/dialogue-pages.ts`.

## On screen

- `NpcView` (`rendering/characters/npc-view.ts`): one skinned model each, at the scale of the player, playing `Idle`. The collider is a cylinder of radius 7, whatever the model. Nothing is pickable, so shots fly through.
- Labels: `rendering/ui/world-anchors.ts` projects a point above each head after each frame; `WorldLabelsComponent` writes the `transform` of its elements directly, without change detection.
- `DialogueBoxComponent` writes the text letter by letter. E, Space, Enter or a click shows the whole page, then turns it.
