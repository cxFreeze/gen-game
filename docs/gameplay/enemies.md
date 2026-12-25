# Enemies

The rules live in `src/game/gameplay/enemies/`, without any rendering. Shared values are in `enemy-config.ts`, those of each type in `enemy-types.ts`.

## Visual language

1. **Size tells toughness.** The bigger, the more shots it takes.
2. **Shape tells the attack.** A horn shoots far, spikes shoot everywhere, two horns charge.
3. **Color tells the family.** A projectile has the color of its shooter.

Every attack is announced before it leaves.

## Bestiary

| Type | Behavior | Health | Radius | Speed | Detection | Range | Damage | Cooldown | Windup | Wander radius |
|---|---|---|---|---|---|---|---|---|---|---|
| Blob | `shooter` | 30 | 9 | 30 | 280 | 200 | 5 | 3 s | 0.25 s | 60 |
| Hopper | `leaper` | 15 | 6 | 75 | 260 | 90 | 5, contact | 0.8 s | 0.45 s | 50 |
| Spitter | `fan` | 45 | 10 | 35 | 300 | 220 | 5 | 2.2 s | 0.4 s | 60 |
| Spiker | `ring` | 70 | 11 | 12 | 260 | 220 | 5 | 2.6 s | 0.7 s | 40 |
| Lancer | `sniper` | 30 | 8 | 40 | 450 | 420 | 10 | 3 s | 0.9 s | 60 |
| Brute | `charger` | 220 | 18 | 30, charge 260 | 300 | 220 | 10, contact | 2.5 s | 0.7 s | 80 |

Speeds are in world units per second. The cooldown starts with the strike, or at the end of a dash; the windup comes on top of it.

**Elites** are a modifier of any type: health ×2.5, size ×1.4 (model and radius), damage +5. `spawnEnemy` also takes a health and a projectile speed multiplier, which combine with it.

## States

`EnemyBrain` runs one state at a time: `idle` ⇄ `wander` → `alert` → `engage` → `return` → `idle`. A fight can also start again from `return`.

- **`idle`**: still for 3 to 7 s. Then 40% chance to walk, otherwise another rest.
- **`wander`**: walks, at 60% of its speed, to a point within the wander radius of its spawn point. It never leaves that radius.
- **`alert`**: turns to the player for 0.4 s.
- **`engage`**: the behavior of the type.
- **`return`**: recovers all its health at once, which hides its health bar, then walks home without attacking. It enters combat again like a resting enemy. An enemy that cannot get home in three times the expected duration settles where it is.

**Enters combat** when the player is seen within the detection range, is within 60% of it even unseen, hurts the enemy, or when a member of its group enters combat within 150.

**Leaves combat** when the player is dead or in the safe zone, when the enemy reaches the safe zone, or after 4 s with the player beyond 1.8 × the detection range. The distance to its spawn point never counts: an enemy follows the player as far as it goes. A dash that has started runs to its end first, except at the safe zone.

Decisions are drawn from the world seed and the enemy's name (`math/random.ts`).

## Attacks

`EnemyAttack` runs the same sequence for every type: `windup` → `strike` → `recover`, then the cooldown. An enemy does not walk during these phases. Each file of `behaviors/` only describes what differs: movement, attack condition, shots or dash.

| Behavior | Movement | Attack |
|---|---|---|
| `shooter` | Comes to 70% of its range and circles, changing side after each shot | One straight shot |
| `leaper` | Runs at the player | Leaps 110 units at 280/s, direction locked 0.15 s before |
| `fan` | Stays around 175 | Three shots at −15°, 0°, +15° |
| `ring` | Hardly moves | Ten shots all around, each ring shifted by half a step; needs no aim nor free line. One attack out of two is a salvo |
| `sniper` | Stays around 320, backs away under 180 | One very fast shot, aim frozen for the last 0.2 s |
| `charger` | Walks up to the player | Charges 280 units, direction locked 0.2 s before; an obstacle stuns it for 1.5 s |

- **Salvo** (`EnemyBehavior.salvo`): successive volleys of one attack, sent while the enemy stands still. A fight starts with the normal attack, then the two alternate. The windup is the same, and the cooldown starts with the last volley. A salvo that has started runs to its end, unless the enemy dies or reaches the safe zone.
- The salvo of the Spiker is 4 rings of 12 shots, 200 ms apart, each one turned by 6° (a fifth of the gap) from the previous one. At its preferred distance of 150, following a gap takes 79 units per second, less than the walk of the player (85). Farther away, the gaps are wide enough not to follow them exactly.
- A dash hits by contact, with a test of circles, once at most. It ends on the player.
- A player rolling through a dash is not touched while invulnerable.
- `Enemy.speedMultiplier` and `Enemy.rateMultiplier` (1 by default, 0 to stop) are lasting factors. The first drives movement, the second the windups, rests and cooldowns. The cold multiplies both.

## Status effects

`combat/status-effects.ts` holds the rules and `statusConfig` the values. Each enemy has its own `StatusEffects`.

| Effect | Rule | Tint |
|---|---|---|
| Burn | 4 damage per second and per charge, 3 charges at most. Every new charge sets the time of all of them back to 3 s | Orange |
| Poison | 2 damage per second and per charge, 5 charges at most. Each charge lasts 6 s; at the maximum, a new one replaces the oldest | Green |
| Cold | Speed and rate ×0.65 for 2.5 s | Light blue |
| Freeze | The 4th cold hit in a row stops the enemy for 1.2 s. Cold hits then count for nothing toward a freeze for 4 s | Pale blue, stronger |

- Damage over time comes in whole points every 0.5 s. It provokes the enemy, but does not flash.
- An enemy that dies poisoned gives one charge to those within 50.
- Only one tint shows: freeze, then burn, poison and cold.
- Effects do not exist on the player. The boss resists them (`StatusResistance`, see [boss.md](boss.md)).

## Group rules

- **No friendly fire**: projectiles fly through enemies. An enemy whose line is cut by an ally or the scenery does not shoot and walks around.
- **Arena**: while `EnemySystem.arena` is set, no enemy crosses its wall.
- **Separation** (`enemy-separation.ts`): enemies closer than the sum of their radii + 6 push each other; the push adds to the movement.
- **Surrounding**: fighting enemies are given places around the player at least 60° apart, or evenly spread when there are too many.
- **Bodies**: enemies and the player never block each other through the collision engine alone. Gameplay stops an enemy at the player's circle, so that the player is never trapped. Enemies pass through each other during a dash.

## Safe zone

`world/safe-zone.ts`, from the hub settings of `worldConfig`:

- no enemy appears within `hub.safeRadius` (900) of the hub center;
- no enemy comes closer than `hub.radius + hub.enemyMargin`; a chase that gets there ends. A player inside is safe;
- an enemy projectile that enters the village (`hub.radius`) vanishes, without an impact.

## Spawning and deaths

`EnemySystem.spawnEnemy({ type, position, chunk, slot, isElite?, groupId?, healthMultiplier?, projectileSpeedMultiplier? })` returns `false` when there is no room. A slot of a chunk stays empty after a death. The enemies of a place form one group; in the forest, only those that appear together do.

`EnemySystem.onEnemyDeath(listener)` reports each death once: type, position, elite status, group, chunk, slot, and whether it served the boss (`isServant`). It returns the function that unsubscribes.

## Presentation

Gameplay describes, rendering draws (`enemy-presentation.interface.ts`).

- `EnemyAppearance`, given once to `GameView.createEnemy`: `type`, `isElite`, `scale` (1 or 1.4), `radius` (`scale` included).
- `EnemyBody.showRecovery`, called when an enemy forgets the player and gets all its health back: its health bar disappears.
- `EnemyPresentation`, given to `EnemyBody.present` on every frame of a living enemy: `motion`, `motionProgress`, `movementSpeed`, `status` (the effect to show, or `null`), and `attack` (`kind`, `phase`, `progress`, `direction`, `isDirectionLocked`, `length`, `volleyCount`, `nextVolleyProgress`). The meaning of each field is documented in the file.

`EnemyView` (`rendering/characters/enemy-view.ts`) is a `MonsterView`, like the boss: an invisible cylinder with the model as its child. The cylinder moves, collides, blocks the view and gives the hit radius; the model is only decoration. Against the scenery, it uses 70% of its radius, so that big enemies can walk between trees. The animations, the ground announcements and the elite crown are described in [enemy-animation.md](../rendering/enemy-animation.md).
