# Player combat

The rules live in `src/game/gameplay/`, without any rendering. The values are in `player/player-config.ts`.

## Sides and hits

- A projectile has a side (`Faction`: `player` or `enemy`) and only hits the opposite one. Enemy projectiles fly through enemies.
- A hit is a test of circles on the ground (`combat/hit-test.ts`): the projectile's radius against the character's hit radius (player 6; enemies in [enemies.md](enemies.md)). Heights are ignored.
- The whole step of the frame is tested, so a fast projectile cannot jump over a target. The first step starts at the shooter, because the muzzle is about 14 units ahead: an enemy standing between the two is hit.
- The scenery does not use circles. A ray cast at creation gives the distance to the first obstacle (`obstacleDistance`).
- The radius of a projectile is `1.25 × ∛damage`, and its drawn size is the same.

## Projectiles

A projectile shows an impact when it hits a character or an obstacle. At the end of its range, or at the edge of the world, it simply vanishes.

`ProjectileTrajectory` moves a projectile step by step (position += speed × elapsed time), so its direction may change on the way later. At most 300 projectiles are in flight: a new one replaces the oldest, without an impact effect.

## Player statistics

`computePlayerStats(base, modifiers)` applies the fixed bonuses, then the multipliers, then the limits (health ≤ 100, fire rate ≤ 10 per second, arc ≤ 180° on each side, roll cooldown ≥ 0.4 s).

A `StatModifier` is one effect on one statistic: `{ stat: 'damage', multiply: 1.2 }` or `{ stat: 'health', add: 10 }`. Upgrades and items will each produce a list, and `Player.setStatModifiers(all)` replaces the previous ones.

`Character` reads its statistics through an accessor, so a change applies at once. A higher maximum health does not heal.

## Firing arc

- Moving: the body turns toward the movement. Still: it turns toward the aim, at 540° per second at most.
- A shot leaves only when the angle between the body and the aim is at most 100° on either side. Outside, no projectile is created and the firing cooldown is not used.
- `getArcAim` (`player/fire-arc.ts`) also gives the closest limit of the arc, where the rifle points when the aim is outside.

## Roll

`Space` starts a roll (`player/roll.ts`):

| Rule | Value |
|---|---|
| Distance and duration | 110 units in 0.32 s |
| Direction | Movement, or body when still; locked |
| Invulnerability | First 0.25 s |
| Cooldown | 1.1 s, from the end of the roll |

- No shot leaves during a roll.
- It stops against the scenery, when an obstacle takes away more than half of a step, and its cooldown starts.
- It passes through enemies. A roll can end inside one: the player keeps passing through until clear of it, otherwise it would be trapped. The debug teleport follows the same rule.

## Damage

In this order:

1. Nothing happens while the player is invincible (debug), protected by a roll, or protected by a recent hit. Projectiles then fly through.
2. The hit starts 0.7 s of protection, during which the player blinks.
3. The shield absorbs what it can (`player/shield.ts`), first with the points that come back, then with the temporary ones.
4. Health takes the rest.

The shield has two kinds of points:

- **Temporary**: added at once, 40 at most, never restored.
- **Regenerated**: up to the `shieldCapacity` statistic. After 5 s without damage, 5 points come back, then 5 more every 1.5 s.

Nothing gives a shield in the game yet; debug commands do (see `docs/technical/game-ui-contract.md`).
