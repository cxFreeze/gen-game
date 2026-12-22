# Save

Only lasting progression is saved. Nothing from inside a run is.

## Data

| `localStorage` key | Content | Owner |
|---|---|---|
| `gen-game.save` | `PlayerProfile` | `SaveService` (`src/app/core/save/save.service.ts`) |
| `gen-game.settings` | `{ language }` | `TranslationService` |

`PlayerProfile` is declared in `src/game/gameplay/progression/player-profile.interface.ts`; `createPlayerProfile()`, next to it, gives the starting values. `gameplay/game`, `runtime/game-runtime`, and `GameRuntimeService` re-export both, because Angular only reaches the game through that service.

## Flow

1. `SaveService` reads the save once, when it is created.
2. `GameSessionService` passes `SaveService.profile()` to `GameRuntimeService.start`.
3. The game owns the profile during the session. It replaces the object instead of changing it.
4. `profile$` emits at startup and whenever the content changes. `GameSessionService` passes each profile to `SaveService.save`, which writes it at once.

The end of a run (death, victory, abandonment) publishes the profile of the next day at once, before any end screen: see [run-flow.md](../gameplay/run-flow.md).

The main menu shows `SaveService.profile()`, always up to date, as long as `hasProgress` is true. `reset()` writes a new profile over the save; `gen-game.settings` stays.

`null` on `profile$` means that no session is running; it is never saved.

## Reading

- Missing entry, invalid JSON, not an object, or unknown version: new profile. It overwrites the unreadable save when the next session starts.
- Known version: each field is checked on its own. An invalid field gets its starting value, the others are kept. Counts must be non-negative integers, and `day` at least 1.

## Storage unavailable

`local-storage.ts` catches every storage error (private browsing, quota). The game then runs without saving, and `SaveService` keeps the profile in memory until the page is closed.

## Migrations

When the format changes, increase `version` in the interface and in `createPlayerProfile`, then convert older versions at the start of `readProfile`, before its version check. A save from a newer version is not readable by an older game and is replaced.
