# Game and interface contract

The game decides; Angular displays, translates, and saves. They exchange plain data and identifiers only, never displayed text.

```text
Game (gameplay) ── getUiSnapshot(), takeEvents() ──► GameRuntime ──► game-observables ──► GameRuntimeService (signals)
Game (gameplay) ◄── send(command) ── GameRuntime ◄── send(command) ── GameRuntimeService
```

Types live in `src/game/gameplay/ui/` (`ui-snapshot.interface.ts`, `ui-command.interface.ts`). `gameplay/game` and `runtime/game-runtime` re-export those that Angular uses.

## From the game to Angular

Streams of `src/game/runtime/game-observables.ts`, all exposed as signals by `GameRuntimeService`:

| Stream | Content | Without a session |
|---|---|---|
| `hud$` | Health, maximum health, shield points, roll charge (0 to 1), crystals, items, `stats`, boss, prompt | Zeros and empty values |
| `runState$` | `status`: `playing`, `dead`, or `victory`; `summary`: `null` while playing, otherwise `day`, `duration` (ms), `enemiesDefeated`, `placesCleared`, `crystalsEarned`, `items`, `isNewRecord` (a victory faster than all those before; the best time itself is in the profile) | `playing`, `null` |
| `interaction$` | Panel to open (`kind`: `dialogue`, `shop`, `item`), or `null`. See [Interactions](#interactions). For `item`: `items`, one to take (`id`) | `null` |
| `profile$` | Profile to save | `null` |
| `worldAnchors$` | Labels of the NPCs on screen: `npc`, and `x`, `y` as fractions of the canvas from its top left corner. Not a signal: it can change on every frame | Empty |
| `gameEvent$` | One-time events: `{ type: 'place-cleared', place, x, y }` when the last enemy of a place dies or the boss dies (`place`: `town`, `hamlet`, `camp` or `lair`; the position is its center; the interface does not show it); `{ type: 'boss-defeated' }`; `{ type: 'item-obtained', item }`; `{ type: 'chest-opened', chest }` | — |

- The runtime reads the snapshot on every frame and after every command. Each stream emits only when the content of its data has changed.
- `profile$` and `gameEvent$` are also available as observables on `GameRuntimeService`. Use them when every value matters: a signal only keeps the last of several values set in a row.
- `rollCharge` is 0 during a roll, then rises in steps of 0.05 and reaches 1 when the next roll is ready.
- `items` lists the items of the run (`id`) in the order they were obtained, each of them once. `prompt` is `talk` close to an NPC, `open` next to a closed chest, and `null` during a conversation.
- `stats` gives the final statistics of the player, upgrades and items included: `damage`, `fireRate` (shots per second), `speed` (world units per second, without the slowdown of the shots), `range` (world units), `criticalChance` (0 to 1) and `shieldCapacity` (points). The maximum health is `maxHealth`.
- While `interaction$` holds an `item`, the runtime pauses the simulation. The pause of the user is separate.
- `profile$` emits at each crystal collected, so that it is saved at once.
- While it holds a `dialogue` or a `shop`, the runtime suspends the player's commands and the simulation keeps running.
- `boss` is `null` outside of the fight, otherwise `{ id: 'king-blob', healthRatio, phaseThresholds }`.
- `dead` comes 1.2 s after the death, and at once for an abandoned run; `victory` comes 2 s after the opening of the boss chest. The runtime then suspends the player's commands. The profile (`day`, `totalEnemiesDefeated`, `victories`, `bestVictoryTimeMs`) changes without waiting. See [run-flow.md](../gameplay/run-flow.md).

### Interactions

| `kind` | Content |
|---|---|
| `dialogue` | `npc`, `dialogue` (identifier of what is said), `params` (`day`), `service` that opens afterwards: `upgrades`, `armory` or `null` |
| `shop`, `service: 'upgrades'` | `npc`, `upgrades`: for each one `id`, `level`, `maxLevel`, `effect` and `nextEffect` (named values for the text), `step` (`done`, `total`, or `null`), `cost`, `canPurchase`. `nextEffect` and `cost` are `null` at the maximum level |
| `shop`, `service: 'armory'` | `npc`, `items` (`id`), one to take |
| `item` | `items` to choose from |

The game starts with `GameRuntime.start(canvas, { profile })`.

## From Angular to the game

`GameRuntimeService.send(command)` ignores commands until the game has loaded.

| Command | Effect |
|---|---|
| `{ type: 'setInputSuspended', isSuspended }` | Cuts the player's commands while the world keeps running. Held keys must be pressed again afterwards. |
| `{ type: 'takeItem', index }` | Takes one of the items of `interaction$`. An unknown index changes nothing. |
| `{ type: 'declineItem' }` | Leaves the items of `interaction$`: they are lost, and nothing replaces them. |
| `{ type: 'continueInteraction' }` | The last page has been read: opens the service of the NPC, or ends the conversation. |
| `{ type: 'endInteraction' }` | Leaves the conversation or the shop at once. Closing the introduction of the mayor marks it as seen. |
| `{ type: 'purchaseUpgrade', id }` | Buys a level of an upgrade. Refused without enough crystals or at the maximum level. |
| `{ type: 'chooseArmoryItem', index }` | Takes one of the items of the armorer, for free. Refused once an item is chosen. |
| `{ type: 'abandonRun' }` | Ends the run as a death does, without delay. `GameSessionService.abandonRun` sends it, then the interface starts a new session or goes to the main menu. |
| `{ type: 'debugTeleportToNpc', npc }` | Moves the player in front of an NPC, close enough to talk. |
| `{ type: 'debugResetIntro' }` | Sets `hasSeenIntro` to false: the introduction plays at the next start, or when talking to the mayor. |
| `{ type: 'debugSetUpgradeLevel', upgrade, level }` | Sets the level of an upgrade for free, kept between 0 and its maximum. |
| `{ type: 'debugSetInvincible', isInvincible }` | The player takes no damage. Lasts until the end of the session. |
| `{ type: 'debugTeleport', x, y }` | Moves the player to a world position, kept inside the world. Obstacles are ignored, so the player can land inside one. |
| `{ type: 'debugTeleportToPlace', place }` | Moves the player to a free spot just outside the closest place of a kind, on the village side if possible. `place` is `camp`, `occupiedHamlet`, `peacefulHamlet`, `town` or `lair`. A cleared place is chosen only when no other is left. |
| `{ type: 'debugReturnToVillage' }` | Moves the player to the starting position. |
| `{ type: 'debugDamagePlayer', damage }` | Hits the player with the usual rules: no effect while invulnerable or invincible, and the shield absorbs first. |
| `{ type: 'debugHealPlayer', health }` | Heals the player, up to the maximum health. |
| `{ type: 'debugAddShield', points }` | Adds temporary shield points, up to 40. |
| `{ type: 'debugSetShieldCapacity', points }` | Sets the shield points that come back by themselves. 0 removes them. |
| `{ type: 'debugSpawnEnemy', enemy, isElite?, x, y }` | Adds an enemy at a world position, or at a free place within 75 units. Nothing happens when there is none, or outside the world. |
| `{ type: 'debugSpawnEnemyNearPlayer', enemy, isElite?, distance, direction? }` | Same, from the player. The direction is a world angle in radians, 0 (top of the screen) by default. |
| `{ type: 'debugKillEnemies', radius }` | Kills the enemies within this distance of the player. |
| `{ type: 'debugRemoveEnemies' }` | Removes every enemy without killing it. Those of the world come back when their chunk loads again. |
| `{ type: 'debugGiveItem', item }` | Puts an item in the inventory, without a panel. Nothing happens when it is already held. |
| `{ type: 'debugGiveRandomItem' }` | Same with a random item, among those not held. |
| `{ type: 'debugAddCrystals', amount }` | Adds crystals to the profile. |
| `{ type: 'debugSpawnPickup', pickup, distance?, direction? }` | Drops a pickup near the player, 80 away by default. |
| `{ type: 'debugSpawnChest', chest, distance?, direction? }` | Puts a chest near the player, 50 away by default. It opens after 0.5 s at the earliest. |
| `{ type: 'debugOpenChest' }` | Opens the closest closed chest of the loaded chunks, at any distance. |
| `{ type: 'debugClearSave' }` | Replaces the profile with a new one, which is then saved. |
| `{ type: 'debugKillPlayer' }` | Kills the player at once, even invincible. |
| `{ type: 'debugWinRun' }` | Wins the run, as the opening of the boss chest does, without its crystals. |
| `{ type: 'debugSetDay', day }` | Sets the day of the profile, an integer from 1. The current run keeps its own number in the summary. |
| `{ type: 'debugStartBossFight' }` | Wakes the boss and closes the arena, wherever the player is. A player outside stays free until it walks in. |
| `{ type: 'debugSetBossHealth', health?, ratio? }` | Sets the health of the boss, in points or from 0 to 1. At least 1 point is left. |
| `{ type: 'debugForceBossAttack', attack }` | The next attack of the boss, whatever its phase: `ring`, `fan`, `slam`, `spiral`, `summon` or `rain`. An attack in progress ends first. A forced attack cut short by a change of phase starts again after it. |
| `{ type: 'debugKillBoss' }` | Kills the boss, asleep or not, with everything its death brings. |
| `{ type: 'debugAdvanceBossFight', duration }` | Adds milliseconds to the time of the fight without playing them, for the rage. Only during the fight. |

`setInputSuspended` is carried out by the runtime, which owns `PlayerInputs`. The others go to `Game.send`.

The purchases do not need the shop to be open, which helps scripts.

## Interface modes

`GameRuntimeService.mode` is the only signal describing what the screen shows:

| Mode | Comes from |
|---|---|
| `run-over` | `runState$` is not `playing` |
| `paused` | `GameRuntimeService.setPaused(true)` |
| `dialogue`, `shop`, `item` | The `kind` of `interaction$` |
| `playing` | None of the above |

The first matching line wins. Escape switches between `playing` and `paused`, does nothing in `run-over`, and sends `endInteraction` in `dialogue` and `shop`. The end of a run is decided by the game, never deduced from health by Angular.

## `window.ggDebug`

In development mode only (`isDevMode()`), `DebugBridgeService` (`src/app/features/debug/`) gives browser scripts access to the game:

```js
ggDebug.snapshot();
// {
//   isReady: true, mode: 'playing', runStatus: 'playing', seed: '1a2b3c4d',
//   day: 3,
//   run: { day: 3, duration: 65200, enemiesDefeated: 12, placesCleared: 1, crystalsEarned: 34 },
//   profile: { version: 1, crystals: 120, upgrades: { vitality: 3, … }, hasSeenIntro: true, day: 3, victories: 0, bestVictoryTimeMs: null, totalEnemiesDefeated: 210 },
//   player: {
//     x: 7500, y: -100, health: 40, maxHealth: 40, isInvincible: false, isInvulnerable: false,
//     bodyDirection: 3.14, aimDirection: 1.57, canFire: true,
//     roll: { isRolling: false, cooldownRemaining: 0 },
//     shield: { points: 0, capacity: 0 },
//     projectiles: { player: 1, enemy: 0 },
//     region: 1,
//     stats: { damage: 10, fireRate: 2, projectileCount: 1, firingSpeed: 0.7, … },
//   },
//   crystals: 120,
//   items: [{ id: 'twin-barrel' }],
//   pickups: [{ kind: 'crystal-5', x: 5020, y: 310 }],
//   chests: [{ kind: 'wood', x: 5500, y: 900, isOpen: false, isVisible: true }],
//   enemyCount: 1,
//   enemies: [{
//     id: 'char-blob3', type: 'blob', isElite: false, state: 'engage', attackPhase: 'windup',
//     health: 20, maxHealth: 30, x: 5010, y: 320, spawnX: 4980, spawnY: 300,
//     effects: { burn: 1, poison: 0, isChilled: false, isFrozen: false },
//   }],
//   boss: {
//     state: 'fighting', phase: 2, health: 1500, maxHealth: 2600, attack: { kind: 'spiral', step: 'execute' },
//     isEnraged: false, isAirborne: false, fightTime: 42000, servantCount: 3, x: -7500, y: 0,
//     effects: { burn: 0, poison: 0, isChilled: false, isFrozen: false },
//   },
//   places: [
//     { kind: 'village', x: 7500, y: 0, region: 1, status: 'peaceful', remainingEnemies: 0 },
//     { kind: 'camp', x: 3500, y: 1000, region: 1, status: 'occupied', remainingEnemies: 5 },
//   ],
//   npcs: [{ id: 'fred', x: 7599.6, y: -57.5, distance: 107.4, isFacingPlayer: false }],
//   interaction: { kind: 'dialogue', npc: 'fred', dialogue: 'fred.moon', params: { day: 1 }, service: null },
//   upgrades: [{
//     id: 'vitality', level: 3, maxLevel: 80, effect: { hearts: 0 }, nextEffect: { hearts: 0.5 },
//     step: { done: 3, total: 10 }, cost: 10, canPurchase: true,
//   }],
//   armory: { items: ['heavy-slugs', 'oiled-bolt', 'long-barrel'], hasChosen: false },
//   hasSeenIntro: true,
// }
ggDebug.send({ type: 'debugTeleport', x: 0, y: 0 });
```

- `snapshot()` reads the game at the time of the call, even during a pause. `player` is `null` without a session.
- `run` follows the current run, and is `null` without a session. Its `day` is the one of the run, while the first `day` and `profile` go to the next day as soon as the run ends. Without a session, `profile` is the saved one.
- `isReady` is `false` until the game has loaded; `send` does nothing until then.
- `send` accepts every command above. An unknown command is ignored.
- Positions are world coordinates: +x is the left of the screen, +y the top.
- Directions are in radians, from 0 to 2π: 0 is the top of the screen (+y), π/2 the left (+x).
- `canFire` is `true` when the player is alive and not rolling. It ignores the time between two shots.
- `isInvulnerable` covers a roll and the moment after a hit; `isInvincible` is the debug protection. `cooldownRemaining` is in milliseconds.
- `projectiles` counts the projectiles in flight by side.
- `enemies` lists the living enemies of the loaded chunks. `state` is `idle`, `wander`, `alert`, `engage` or `return`; `attackPhase` is `windup`, `strike`, `recover`, `stunned` or `null` (see `docs/gameplay/enemies.md`).
- `boss` is `null` without a session. `state` is `asleep`, `fighting` or `dead`; `attack` is `null` between two attacks, and its `step` is `announce` or `execute`; `fightTime` is in milliseconds.
- `effects` gives the charges of burn and poison and the state of the cold.
- `player.stats` gives every final statistic (`PlayerStats`): speeds in world units per second, `homing` in degrees, durations in milliseconds.
- `pickups` lists those within 500 of the player. `chests` lists every chest that has appeared since the start of the run; `isVisible` means closed and in a loaded chunk.
- `pickup` in the commands is `crystal-1`, `crystal-5`, `crystal-20`, `half-heart`, `heart`, `shield-shard` or `heart-container`; `chest` is `wood`, `iron`, `gold` or `boss`; `item` is an identifier of [loot-and-items.md](../gameplay/loot-and-items.md).
- `armory.items` lists what the armorer would offer now: nothing once an item is chosen.
- `player.region` and the `region` of a place are 1, 2 or 3.
- `places` lists every place of the world: `kind` is `village`, `town`, `hamlet`, `camp` or `lair`; `status` is `peaceful`, `occupied` or `cleared`. `remainingEnemies` is known before the place loads. In the lair, the boss counts as one enemy.
- `enemy` in the spawn commands is `blob`, `hopper`, `spitter`, `spiker`, `lancer` or `brute`.
