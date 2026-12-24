# Lasting progression

Crystals and upgrades are kept in the profile, whatever happens to a run (see [save.md](../technical/save.md)). Items are lost at the end of the run.

Purchases are checked by the game (`Game.send`), which publishes the costs, the effects and whether each purchase is possible. The interface only displays them.

## Wizard: upgrades

`src/game/gameplay/progression/upgrade-definitions.ts`. Going from level `n` to `n + 1` costs `4 + 2n` crystals.

| Upgrade | Each level | Maximum level | At the maximum |
|---|---|---|---|
| Vitality | One tenth of half a heart: +5 health every 10 levels | 80 | +4 hearts |
| Power | +1% damage | 50 | +50% |
| Haste | +0.5% speed | 40 | +20% |
| Rapid Fire | +0.75% fire rate | 40 | +30% |
| Agility | −0.5% roll cooldown | 40 | −20% |
| Fortune | +1% crystals, +0.5% heart chance | 50 | +50%, +25% |

- Each upgrade gives `StatModifier`s, gathered with those of the items in `Game.applyModifiers()`. The limits of `player-config.ts` apply afterwards.
- A purchase applies at once. A new half heart comes full, and a run starts with every heart full.
- The state published for Vitality also has `step`, the levels bought toward the next half heart, and its `nextEffect` is the effect of that half heart.
- A saved level above the maximum counts as the maximum.

## Armorer: one item per run

`src/game/gameplay/progression/armory-offer.ts`. Three different common items, drawn from the seed when the run starts, so that nothing done during the run changes them. The player takes one at most, for free: it is the starting modifier of the run. An item already held at its maximum cannot be taken.
