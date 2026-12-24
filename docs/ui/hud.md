# HUD and screens

`GameOverlayComponent` (`src/app/features/gameplay/game-overlay/`) places the HUD and opens the screens. It only shows what the game publishes: see [game-ui-contract.md](../technical/game-ui-contract.md).

## HUD

| Element | Place | Component |
|---|---|---|
| Hearts, then shield icons | Top left | `health-bar`, `hud/shield-bar` |
| Roll charge | Under the hearts | `hud/roll-gauge` |
| Crystals | Top right, under the FPS counter | `hud/crystal-counter` |
| Boss name, health, and a notch at each phase | Top center, during the fight | `hud/boss-bar` |
| Item obtained | Upper center, 2.5 s each, one after the other | `hud/announcement` |
| `E — Talk`, `E — Open` | Bottom center | `hud/interaction-prompt` |
| Items of the run, with their count | Bottom left | `hud/item-bar` |
| Red edges after a hit | Whole screen | `damage-vignette` |
| Name and role of the NPCs | Above their heads | `world-labels` |

- The keys are not on the HUD: they are listed in the pause menu.
- A cleared place is not announced: its chest appears, and that is enough.
- Nothing on screen points to a direction: no arrow, no compass, no map.
- Labels never speak to the player: see [translation.md](translation.md).

## Screens

One at a time, chosen by `GameRuntimeService.mode`. All of them but the dialogue box open with `DialogService`.

| Mode | Component | Escape |
|---|---|---|
| `dialogue` | `dialogue/dialogue-box` | Ends the conversation |
| `shop` | `shops/upgrade-shop`, `shops/armory` | Closes the shop |
| `item` | `item-panel` | Nothing: only the `Leave it` button gives the items up, so that none is lost by mistake |
| `paused` | `game-menu` | Resumes |
| `run-over` | `run-summary` | Nothing |

### Pause menu

`Resume`, `Abandon run`, `Main Menu`, the language, the keys (`controls-list`) and the items of the run with their effect. `Abandon run` and `Main Menu` both abandon the run, after a confirmation.

Its sizes are fixed: the width of the menu, three equal columns, the height of the buttons, and the height of the list of items, which scrolls. The texts of a language are longer than those of the other, and changing the language must neither resize the menu nor move anything in it. The same rule applies to every window whose language can change while it is open.

### End screen

One component for a death or an abandonment (`The bell tolls`) and for a victory (`Level 1 complete`): day, duration, enemies defeated, places cleared, crystals earned, items carried. A victory also shows the best time, with `New record` when this run has just set it. `Back to the village` starts the next day, `Main Menu` leaves. The title takes the focus, so that a key held at the end of the run presses nothing.

### Main menu

`Play`, `Statistics`, the language and `Reset progress`, which asks for a confirmation and is disabled without progress. The duck of the preview looks at the pointer (see [player-rig.md](../rendering/player-rig.md)).

`Statistics` opens `StatisticsComponent` (`src/app/features/main-menu/statistics/`) over the menu: the day, the crystals, the enemies defeated, the victories over the King Blob and the best time, one per line. Times are written with `formatDuration` (`src/app/shared/format-duration.ts`), like on the end screen.

### Confirmation

`ConfirmationComponent` (`src/app/shared/confirmation/`) opens over the menu that asks. `Cancel` has the focus, and Escape cancels.

## Debug panel

`$` shows it. It sends the debug commands of [game-ui-contract.md](../technical/game-ui-contract.md): invincibility, enemies, places, NPCs, crystals, items, end of the run, next day, introduction, save.
