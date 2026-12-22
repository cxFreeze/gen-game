# Boss: the King Blob

The rules live in `src/game/gameplay/enemies/boss/`, without any rendering. Every value is in `boss-config.ts`.

| File | Role |
|---|---|
| `boss.ts` | The boss: sleep, phases, chain of attacks, jump, rain, contact |
| `boss-patterns.ts` | What each attack does and when, and the choice of the next one |
| `boss-fight.ts` | The lair: start and end of the fight, arena, servants |
| `boss-presentation.interface.ts` | What rendering receives |

## The fight

- The boss appears asleep at the center of the lair with its chunk. Shots fly through it.
- It wakes up when the player is closer than 180 to the center. A wall of jelly closes the arena (radius 205) and only falls with the boss: neither the player, even rolling, nor an enemy crosses it (`world/arena.ts`).
- It has 2600 health, a hit radius of 38, and its body deals 10 damage.
- When the player dies, it stops attacking.

| Phase | Health | Rest between attacks | Attacks |
|---|---|---|---|
| 1 | 100% | 1.2 s | Ring, Fan, Slam |
| 2 | 66% and under | 0.9 s | + Spiral, Summon |
| 3 | 33% and under | 0.7 s | + Rain |

- At a change of phase, it stops for 1 s and everything in flight vanishes, for both sides. A jump ends first.
- The next attack is drawn at random, never the same twice in a row. Summon is left out while six servants are alive.
- **Rage**: after 150 s of fight, rests are 30% shorter.

## Attacks

| Attack | Announcement | Effect |
|---|---|---|
| `ring` | Swells, 0.6 s | 3 rings of 16 projectiles, 0.6 s apart, each shifted by half a step |
| `fan` | Leans to the player, 0.5 s | 3 volleys of 5 over 50°, aimed one by one |
| `slam` | In the air for 1 s, the landing marked on the ground | 10 damage under it, and a wave of 24 slow projectiles. Three jumps in a row in phase 3 |
| `spiral` | Spins, 0.5 s | For 4 s, arms turning at 140° per second fire every 0.08 s: 2 arms in phase 2, 4 in phase 3, which turn back halfway |
| `summon` | Trembles, 0.8 s | 4 hoppers or blobs, within the limit of 6 servants alive |
| `rain` | Circles on the ground, 0.9 s each | 10 drops around the player over 3 s, 5 damage in each circle |

- A jump lands where the player was when it started, but always inside the arena.
- In the air, the boss can neither hit nor be hit; burn and poison go on. A player caught under a landing can walk out of it.
- Projectiles fly at 110 to 160 per second and deal 5 damage. They ignore the scenery and vanish 15 behind the wall. The densest attack, the four-arm spiral, keeps about 70 in flight, for a limit of 300 in the game.
- Servants have the health of region 3, fight at once, stay in the arena, and die with the boss.

## Resistances

`StatusResistance` (`combat/status-effects.ts`): burn and poison deal half their damage, the cold slows by 15% instead of 35%, and nothing freezes it. The cold slows its movements, attacks and rests, but not the time of the rage.

## The end

1. The boss bursts, the wall falls, every projectile and servant disappears. The game sends `boss-defeated`, then `place-cleared` for the lair.
2. The boss chest appears at the center of the lair. Opening it gives its 150 crystals at once, so that leaving at that moment loses nothing. The crystals that then fly to the player are only a picture.
3. Opening it saves the victory (`victories`, `bestVictoryTimeMs`) and the next day at once. See [run-flow.md](run-flow.md). The run ends as a `victory` 2 s later, while the crystals fly.

The time of a run leaves out loading and pauses.

## Presentation

`BossView` is described in [enemy-animation.md](../rendering/enemy-animation.md). The health bar is in the interface (`hud/boss-bar`), with a notch at each change of phase.

Debug commands and `ggDebug.snapshot().boss` are in [game-ui-contract.md](../technical/game-ui-contract.md).
