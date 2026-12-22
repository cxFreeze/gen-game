# WORK IN PROGRESS

live demo : https://cxfreeze.github.io/gen-game/

## Development

This project uses Angular 22 with standalone components, signals, and zoneless change detection. `zone.js` is not installed.

- `npm start`: start the Angular development server
- `npm run build`: create the production bundle in `dist/`
- `npm test`: run gameplay, session lifecycle, save, translation, and input regression tests in Node without a browser or application build (Node 24+)

The Angular shell is split between `GameViewportComponent`, which exposes the canvas and forwards its lifecycle to `GameSessionService`, and `GameOverlayComponent`, which places the HUD and the debug panel and opens the screens. `AppComponent` keeps the menu visible during loading. `GameUiService` owns the loading state; `DebugPanelService` owns debug controls and statistics. They expose read-only signals.

The game is available in English and French. `TranslationService` (`core/i18n`) provides every displayed text; the language is chosen in the main and pause menus. See [docs/ui/translation.md](docs/ui/translation.md).

`SaveService` (`core/save`) keeps the lasting progression in `localStorage`. `GameSessionService` starts each session with the saved profile and saves the ones published by the game. A run ends with a death, a victory or an abandonment, which brings the next day: see [docs/gameplay/run-flow.md](docs/gameplay/run-flow.md). The save is described in [docs/technical/save.md](docs/technical/save.md), the HUD and the screens in [docs/ui/hud.md](docs/ui/hud.md).

The application opens on `MainMenuComponent` with a Play button, the saved progression, its reset, and the player duck looping its `Idle` animation. Clicking Play changes that preview to `Running` in the same Babylon scene and shows `Loading...` while the gameplay viewport starts behind it. Once the game is ready, the menu and its preview are disposed. `MenuRuntime` owns the preview scene implemented by `MenuView`; it loads only the player model and its rifle. Cancelling a pending preview load disposes any late asset result.

Angular infrastructure lives under `src/app/core/`, features under `src/app/features/`, and reusable UI components and directives under `src/app/shared/`. `features/gameplay` owns the viewport, HUD, screens, loading, and session lifecycle; `features/debug` owns the debug panel and FPS counter. Services stay alongside the feature they serve.

`core/game-runtime/GameRuntimeService` is the Angular entry point to `src/game/runtime/`. It exposes the HUD, run state, interface mode, profile, current seed, statistics, and debug control state through read-only signals, and sends interface commands to the game with `send(command)`. In development mode, `window.ggDebug` gives browser scripts a snapshot of the game and the same commands. See [docs/technical/game-ui-contract.md](docs/technical/game-ui-contract.md). Debug reads those signals directly; `GameSessionService` manages startup, loading, and shutdown without depending on debug services.

The game code lives in `src/game/`, independently of Angular:

```text
game/
  gameplay/     # Entities, combat, items, loot, NPCs, progression, boss, run, world and spawn rules
  rendering/    # Babylon views, assets, physical queries, meshes, animations, effects, camera, lighting
  input/        # Browser keyboard, pointer, and virtual joystick
  runtime/      # Startup/shutdown, dependency wiring, frame loop, statistics, debug, seed creation
  math/         # Shared numeric helpers, plain coordinates, deterministic random calculations
```

Gameplay depends only on gameplay and math modules. It contains no Angular, Babylon, or browser APIs. `Character`, `Player`, `Enemy`, and `Projectile` own movement decisions, firing, damage, death, and projectile lifetime. `Player`, `Enemy`, and `Boss` extend `Character`. Systems such as `EnemySystem`, `ProjectileSystem`, and `LootSystem` also live in gameplay. These entities receive physical and visual operations through interfaces such as `PlayerBody`, `EnemyBody`, and `ProjectileBody`, using plain coordinates. Rendering implements those interfaces with `PlayerView`, `EnemyView`, and `ProjectileView`; it contains no entity or combat logic.

`Game` owns one gameplay session, its entities, player commands, and world updates. It receives a `GameView`, which creates the bodies, answers physical queries, and draws the world, and the saved profile. `GamePresentation` implements `GameView` in rendering. Time only comes from the duration given to `game.update`. Runtime creates `GamePresentation`, `GameLifetime`, and `Game` instances with constructors, forwards input snapshots to `game.update` and interface commands to `game.send`, publishes the interface data the game returns, gives the player position and the impacts of the frame to the camera (`WorldView`), and disposes the session. `GameSeed` creates and applies a random seed, exposed through its `value` property. ESLint prevents rendering from importing gameplay implementations and runtime from accessing individual entities and systems. The gameplay and math modules are also type-checked without the DOM library in the test suite.

Types and configuration live beside their domain: player statistics and speed in `gameplay/player`, world dimensions and placement settings in `gameplay/world`, and loading batches in `rendering/scene`. Files containing only interfaces or type aliases use the `.interface.ts` suffix. Gameplay owns spawn coordinates, character identifiers, chunk selection, enemy spawning, and remembered enemy deaths. World placement receives random functions and configuration explicitly; `WorldRenderer` draws the chunks requested by gameplay, while its render queue manages progressive rendering. `WorldView` handles the camera and obstacle transparency.

Each game session owns its cancellation signal, loading notifications, subscriptions, and deferred work. Stopping a session releases input listeners, Babylon resources, asset containers, and shared instances. A pending asset request may finish after cancellation, but its result is disposed without resuming the old session.

## Documentation

| Topic | Files |
|---|---|
| Game rules | [player combat](docs/gameplay/player-combat.md), [enemies](docs/gameplay/enemies.md), [boss](docs/gameplay/boss.md), [loot and items](docs/gameplay/loot-and-items.md), [progression](docs/gameplay/progression.md), [NPCs and dialogue](docs/gameplay/npcs-and-dialogue.md), [run flow](docs/gameplay/run-flow.md) |
| World | [shape](docs/gameplay/world-shape.md), [roads and places](docs/gameplay/roads-and-places.md), [regions and encounters](docs/gameplay/regions-and-encounters.md), [population](docs/gameplay/world-population.md) |
| Rendering | [asset loading](docs/rendering/asset-loading.md), [player rig](docs/rendering/player-rig.md), [enemy animation](docs/rendering/enemy-animation.md), [feedback effects](docs/rendering/feedback-effects.md), [hit flash](docs/rendering/character-hit-flash.md), [health bars](docs/rendering/health-bars.md), [performance](docs/rendering/performance-analysis.md) |
| Interface | [HUD and screens](docs/ui/hud.md), [translation](docs/ui/translation.md) |
| Technical | [game and interface contract](docs/technical/game-ui-contract.md), [save](docs/technical/save.md) |
