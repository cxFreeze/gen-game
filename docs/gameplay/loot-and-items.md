# Loot and items

The rules live in `src/game/gameplay/loot/` and `src/game/gameplay/items/`, without any rendering. Distances and durations are in `loot-config.ts`, chances in `loot-tables.ts`.

## Pickups

`PickupSystem` throws pickups from their origin; none can be collected before it lands (0.45 s).

| Kind | Effect |
|---|---|
| `crystal-1`, `crystal-5`, `crystal-20` | Crystals, added to the profile at once |
| `half-heart`, `heart` | 5 or 10 health. Stay on the ground while health is full |
| `shield-shard` | 10 temporary shield points. Collected even when they cannot all be kept |
| `heart-container` | +10 maximum health for the run, filled. With 100 maximum health, it is worth two hearts |

- Everything is collected within 20. Crystals fly to the player from 60, and always catch up.
- A pickup disappears when its chunk is unloaded.
- `crystalGain` applies when a crystal is collected. The parts of a crystal add up until they make a whole one.
- The crystals of the boss chest are the exception: the chest gives their value when it opens, with `crystalGain`. They fly from any distance and give nothing on arrival (`isCredited`).
- `PickupBody.showCollection` is called for a collected pickup only, not for one that disappears with its chunk. Its sparks are described in [feedback-effects.md](../rendering/feedback-effects.md).

## Enemy loot

| Enemy | Crystals |
|---|---|
| Hopper, blob | 1 |
| Spitter, spiker, lancer | 2 |
| Brute | 5 |

- 8% half heart, 3% heart, never both. Both chances double when the player has 10 health or less, and are multiplied by `heartChance`.
- An elite drops three times the crystals, plus a heart or a shard (one chance in two).
- A servant of the boss only drops a heart, 15% of the time, multiplied by `heartChance`.

## Chests

| Kind | Where | Content |
|---|---|---|
| `wood` | Peaceful hamlet | 5 to 10 crystals, and a heart (60%), a shard (25%) or 15 crystals (15%) |
| `iron` | Cleared camp or hamlet | 8 to 15 crystals, and an item (40%), a heart container (20%), two shards (15%), two hearts (15%) or 20 to 30 crystals (10%) |
| `gold` | Cleared town | 25 to 40 crystals, one item to choose out of three, and a heart container (35%) |
| `boss` | Lair, once the boss is dead | 150 crystals, given at the opening. Wins the run |

- A chest stands on the reward position of its place, found while the chunk is filled.
- It opens with the interaction key within 35, or by walking on it (12). It cannot open during its first 0.5 s.
- An open chest disappears and never comes back during the run. A closed one comes back with its chunk.
- **Guarantees**: the first iron chest of the run holds an item, and so does the one after two iron chests without any.
- When every item is held, crystals replace the item of an iron chest, and a gold chest only gives its crystals and its heart container.
- The content comes out first. The panel of the item opens 0.7 s later.

## Items

`item-definitions.ts` describes each item as a list of `StatModifier`s. `Inventory` keeps the items held and gives all the modifiers to `Player.setStatModifiers`. Nothing else knows what an item does. Items last for the run and are not saved.

- An item is unique: it is held or not, and never offered again once it is held.
- An item only brings gains: no modifier takes anything from the player, and no text announces the loss of a statistic. `twin-barrel` states the damage of each of its projectiles: the damage of the player does not change, and the whole shot deals more.
- Every item has the same chance to be drawn.
- Names and effects refer to equipment, not to creatures or legends.

| Item | Effect |
|---|---|
| `heavy-slugs` | +4 damage |
| `oiled-bolt` | Fire rate ×1.25 |
| `long-barrel` | Range ×1.25, projectile speed ×1.2 |
| `hollow-points` | +20% critical chance |
| `light-stock` | Speed ×1.1, roll recharged 15% faster (cooldown ÷ 1.15) |
| `lucky-clover` | +25% crystals, chance of hearts ×1.5 |
| `twin-barrel` | +1 projectile per shot, each dealing 70% of the damage (`shot.damageRatios`) |
| `piercing-rounds` | +2 enemies pierced |
| `ember-rounds` | 1 charge of burn per hit |
| `venom-rounds` | 1 charge of poison per hit |
| `frost-rounds` | 1 cold hit per hit |
| `ricochet` | 1 ricochet, at 70% of the damage |
| `swivel-harness` | +30 points of speed kept while firing (70% → 100%) |
| `first-aid-kit` | Each enemy defeated has a 5% chance to restore 5 health |
| `explosive-tips` | Explosion of 50% of the damage |
| `homing-feathers` | Projectiles turn 60° per second |
| `reinforced-plate` | +10 shield capacity |
| `overclock` | Each shot has a 20% chance to leave twice |

`getRifleAccessories` (`items/rifle-accessories.ts`) tells what the items add to the look of the rifle: a second barrel for `twin-barrel`, a scope for `long-barrel`, and a canister for the last element obtained. See [player-rig.md](../rendering/player-rig.md).

What the projectiles do is in [player-combat.md](player-combat.md), burn, poison and cold in [enemies.md](enemies.md).

`drawItems(count, isAvailable, random)` draws different items among those available, each with the same chance. `Game.canOfferItem` tells which ones are: neither held, nor waiting in the offer of another chest. The armorer follows the same rule (see [progression.md](progression.md)).

`ItemOffers` queues the choices: one panel at a time, one item taken from each. The player may also leave the items of a panel (`declineItem`): they are lost, nothing replaces them, and the chest counts as having given its item. An item obtained elsewhere leaves the offers that wait. The choices are dropped when the player dies.

## Adding an item

1. Add its identifier and its definition in `item-definitions.ts`. A new effect needs a statistic in `PlayerStats`.
2. Draw its icon in `src/app/shared/icon/icon-bitmaps.ts`, under the same identifier.
3. Add `item.<id>.name` and `item.<id>.effect` to both translations, and the identifier to `itemIds` in `debug-panel.service.ts`.

The compiler reports a missing icon or text. It does not report an item missing from the debug panel.
