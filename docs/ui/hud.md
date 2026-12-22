# HUD and screens

`GameOverlayComponent` (`src/app/features/gameplay/game-overlay/`) places the HUD and opens the screens. It only shows what the game publishes: see [game-ui-contract.md](../technical/game-ui-contract.md).

## HUD

| Element | Place | Component |
|---|---|---|
| Hearts, then shield icons | Top left | `health-bar`, `hud/shield-bar` |
| Roll charge | Under the hearts | `hud/roll-gauge` |
| Crystals | Top right, under the FPS counter | `hud/crystal-counter` |
| Boss name, health, and a notch at each phase | Top center, during the fight | `hud/boss-bar` |
| Place cleared, item obtained | Upper center, 2.5 s each, one after the other | `hud/announcement` |
| `E — Talk`, `E — Open` | Bottom center | `hud/interaction-prompt` |
| Items of the run, with their count | Bottom left | `hud/item-bar` |
| Keys | Bottom right | `hud/controls-hint` |
| Red edges after a hit | Whole screen | `damage-vignette` |
| Name and role of the NPCs | Above their heads | `world-labels` |

- The keys stay until the duck has moved, fired and rolled once during the run. The game decides (`isControlsHintVisible`). They are hidden during a dialogue, whose box takes the same place.
- Nothing on screen points to a direction: no arrow, no compass, no map.
- Labels never speak to the player: see [translation.md](translation.md).

## Screens

One at a time, chosen by `GameRuntimeService.mode`. All of them but the dialogue box open with `DialogService`.

| Mode | Component | Escape |
|---|---|---|
| `dialogue` | `dialogue/dialogue-box` | Ends the conversation |
| `shop` | `shops/upgrade-shop`, `shops/armory` | Closes the shop |
| `item` | `item-panel` | Nothing: an item has to be taken |
| `paused` | `game-menu` | Resumes |
| `run-over` | `run-summary` | Nothing |

### Pause menu

`Resume`, `Abandon run`, `Main Menu`, the language, the keys (`controls-list`, shared with the HUD) and the items of the run with their effect. `Abandon run` and `Main Menu` both abandon the run, after a confirmation.

### End screen

One component for a death or an abandonment (`The bell tolls`) and for a victory (`Level 1 complete`): day, duration, enemies defeated, places cleared, crystals earned, items carried. A victory also shows the best time, with `New record` when this run has just set it. `Back to the village` starts the next day, `Main Menu` leaves. The title takes the focus, so that a key held at the end of the run presses nothing.

### Main menu

`Play`, the language and `Reset progress`, which asks for a confirmation and is disabled without progress. With progress: the day, the crystals, the number of victories over the King Blob, and the best time. Both screens write times with `formatDuration` (`src/app/shared/format-duration.ts`).

### Confirmation

`ConfirmationComponent` (`src/app/shared/confirmation/`) opens over the menu that asks. `Cancel` has the focus, and Escape cancels.

## Debug panel

`$` shows it. It sends the debug commands of [game-ui-contract.md](../technical/game-ui-contract.md): invincibility, enemies, places, NPCs, crystals, items, end of the run, next day, introduction, save.
