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

`ProjectileTrajectory` moves a projectile step by step (position += speed × elapsed time), so its direction can change on the way (`redirect`). Rendering then measures the distance to the next obstacle again (`ProjectileBody.measureObstacleDistance`). At most 300 projectiles are in flight: a new one replaces the oldest, without an impact effect.

## Player statistics

`computePlayerStats(base, modifiers)` applies the fixed bonuses, then the multipliers, then the limits (health ≤ 100, fire rate ≤ 10 per second, firing speed ≤ 100%, roll cooldown ≥ 0.4 s, 4 projectiles per shot, critical chance ≤ 100%).

A `StatModifier` is one effect on one statistic: `{ stat: 'damage', multiply: 1.2 }` or `{ stat: 'health', add: 10 }`. The upgrades (see [progression.md](progression.md)) and the items (see [loot-and-items.md](loot-and-items.md)) each produce a list, and `Player.setStatModifiers(all)` replaces the previous ones.

`Character` reads its statistics through an accessor, so a change applies at once. A higher maximum health does not heal.

## Shots

`Player.fire` sends every projectile of a shot in a fan, 8° apart. With 1, 2, 3 or 4 projectiles, each deals ×1, ×0.7, ×0.55 or ×0.45 of the damage. Each one can be a critical hit on its own (×2 damage).

With `doubleShotChance`, the whole shot can leave a second time at once, turned by 4° (`doubleShotAngle`) so that every projectile can be seen. The firing cooldown is used once.

A projectile carries its effects (`ProjectileEffects`), taken from the statistics when it leaves. On each hit:

1. The enemy takes the damage, then the charges of burn, poison and cold (see [enemies.md](enemies.md)).
2. **Explosion**: enemies whose body is within 35 take a part of the damage, except those this projectile has already hit. It gives no charges. It also happens on an obstacle, but not at the end of the range.
3. **Piercing**: the projectile goes on. It never hits the same enemy twice.
4. **Ricochet**, once piercing is used up: it leaves for the closest enemy within 120 that it has not hit, with 70% of its damage. Without any, it ends.

**Homing** turns a projectile every 50 ms toward the closest enemy ahead (90° on each side) within 150.

A projectile is orange with burn, green with poison and light blue with cold. With several, the projectiles take each color in turn.

## Aiming

A shot leaves in the direction of the aim, whatever the direction of the body.

- **Speed**: while the trigger is held, the player walks at its `firingSpeed` (70% of its speed). The full speed comes back the moment the trigger is released.
- **Aiming stance**: while the trigger is held, and 0.4 s after (`aimHold`), the torso and the rifle face the aim. The 0.4 s keep the player from swinging between two shots.
- **Walking in the stance**: the body stays on the axis of the movement, so the player walks straight and aims to the side. When the aim is more than 110° away from the movement, the player turns round and walks backward; it walks forward again below 70° (`backwardWalk`). Between the two, it keeps going the way it was; it starts forward.
- **Turning round in the stance**: 540° per second at most (`aimTurnSpeed`), so 0.33 s for a half-turn. The body always turns on the side of the aim, even when it is the longer way: the aim is then never more than 110° away from it, which the torso can cover ([player-rig.md](../rendering/player-rig.md)).
- **Out of the stance**: a moving body turns toward the movement. A still one faces the aim, in the stance or not.
- The roll is never slowed down.

## Roll

`Space` starts a roll (`player/roll.ts`):

| Rule | Value |
|---|---|
| Distance and duration | 65 units in 0.3 s |
| Direction | Movement, or body when still; locked |
| Invulnerability | First 0.24 s |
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

Shield shards give temporary points, and the `reinforced-plate` item a capacity (see [loot-and-items.md](loot-and-items.md)).
