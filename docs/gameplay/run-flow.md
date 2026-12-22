# Run flow

A run is one day of the duck: it starts at the village and ends with a death, a victory or an abandonment. `RunState` (`src/game/gameplay/run/run-state.ts`) follows it; `Game` tells it what happens.

## Ends

| End | Cause | Announced after | Status |
|---|---|---|---|
| Death | No health left | 1.2 s, while an off-white cloud covers the duck | `dead` |
| Victory | Opening of the chest left by the boss | 2 s, while its crystals fly to the player | `victory` |
| Abandonment | `Abandon run` or `Main Menu` in the pause menu, once confirmed | At once | `dead` |

A run only ends once: whatever comes after its first end changes neither the day nor the outcome. A death during the 2 s of a victory is still a victory.

The profile changes at the end itself, not at its announcement, so closing the page on the end screen loses nothing:

- `day` + 1, whatever the end;
- `totalEnemiesDefeated` + the enemies of the run;
- after a victory, `victories` + 1, and `bestVictoryTimeMs` when the time is better. The summary then has `isNewRecord`, which is also true for the first victory.

Crystals and upgrades are kept. Items, heart containers and shield are never saved, so they disappear with the session. Closing the page during a run is not an end: the day stays the same, and the enemies of that run are not added to the total.

## Next day

`Back to the village` and `Abandon run` start a whole new session (`GameSessionService.replay`): new seed, new world, saved profile. The day number is shown on the end screen and in the main menu, and used by the mayor.

## Statistics

| Statistic | Counts | Stops |
|---|---|---|
| `duration` | Time played since the end of the loading, without pauses and item panels. One frame counts for 1 s at most, so a hidden tab does not count | At the end |
| `enemiesDefeated` | Every enemy that dies, servants and boss included | At the end |
| `placesCleared` | Camps, hamlets, towns, and the lair | At the end |
| `crystalsEarned` | Crystals picked up. What is spent is not subtracted, and debug crystals are left out | Never: some can still be picked up before the announcement |

They are published in `runState$` with the items carried, once the end is announced. `ggDebug.snapshot().run` gives them at any time.
