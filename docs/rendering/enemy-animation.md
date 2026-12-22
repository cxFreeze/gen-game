# Enemy animation

Enemy models have no skeleton and no animation. Gameplay describes each frame with an `EnemyPresentation` (see [enemies.md](../gameplay/enemies.md)); `EnemyView.present` turns it into a shape and a mark on the ground.

## Body: `characters/enemy-animator.ts`

`EnemyAnimator` changes the scaling, the position and the rotation of the visual only. The collider, which moves and is hit, never changes.

| Mode | When | Shape |
|---|---|---|
| `rest` | `idle` | Slow breathing |
| `hop` | `moving` | Squashed on the ground, stretched in the air; the rate follows `movementSpeed` |
| `alert` | `alert` | Short jump |
| `windup` | Announcement | `shot`: slight swelling. `fan`, `ring`: swells by 20%. `leap`: squashed by 35%. `snipe`: stretches, then freezes. `charge`: trembles sideways, more and more |
| `release` | Strike and rest of a shot | Springs back to the shape at rest, past it once |
| `dash` | Strike of a leap or a charge | Stretched forward; the leap also rises |
| `landing` | Rest after a dash | Damped return |
| `stunned` | `stunned` | Slumped, swaying slowly |

- **Transitions**: a new mode starts from the shape of the last frame. The weight of that shape then fades out, or follows a damped spring that goes past the target.
- **Variety**: the phases of the breath and of the hops, and the hop rate, are drawn from the enemy's name.
- **Cost**: three poses are allocated per enemy, none per frame.
- **Settings**: constants at the top of the file. `hops` is a table per type; the others are shared by all types.

## Ground marks: `effects/telegraph-view.ts`

A mark is visible during the `windup` phase only.

| Attack | Mark |
|---|---|
| `snipe` | Thin line along the shot, wider and brighter once the direction is locked |
| `charge` | Lane as wide as the body, up to the farthest point its front can reach. It fills up from the enemy, and gets brighter once locked |
| `leap` | Faint disc where the leap ends |
| `ring` | Thin circle that grows around the enemy |
| `shot`, `fan` | None: the swelling is enough |

- One mesh per enemy at most, created by its first marked attack, then hidden and shown again. It is released by `showDeath` and `dispose`.
- One material per scene, owned by the scene. The opacity of a mark is the `visibility` of its mesh.
- Marks are not pickable and their names start with `noproj-`, so shots and sight ignore them.
- They are drawn after the grounds and the roads (`groundMarkAlphaIndex` in `soft-edge.ts`), and characters hide them.

## Elite crown

An instance of `enemies/elite-crown.glb`, child of the visual, so it follows its animations. The model is an open ring: its base sinks a little into the head. `crownPlacements` in `enemy-view.ts` gives its height, forward shift and scale per type, in the units of the enemy model.

## Colors and impacts

- The death cloud of an enemy has the color of its projectiles (`projectileColors` in `assets.ts`).
- `ImpactEffects` (`effects/impact-effects.ts`) keeps up to 16 particle systems and reuses them; beyond, a new impact takes over the oldest. All share the flare texture, and take the color of the projectile. Pickups and chests use them too: see [feedback-effects.md](feedback-effects.md).

## Boss

`BossView` (`characters/boss-view.ts`) shares its body with the enemies (`MonsterView`) and gets a `BossPresentation` on every frame.

- **Shape** (`boss-animator.ts`): slumped and breathing slowly when asleep, short jump when waking, trembling at a change of phase, then one shape per attack. The body follows its target shape smoothly, except in a jump. Each volley makes it swell.
- **Color**: the model is dark green (phase 1). A pulsing tint turns it yellow-green (phase 2), then red (phase 3). It replaces 60% of the color at most, so that the crown and the teeth stay readable. An effect such as burn is mixed with it.
- **Circles** (`effects/ground-marks-view.ts`): landing of a jump and drops of the rain. The edge shows the whole area, and a disc fills it until the impact. The meshes are reused; the material is the one of the other marks. A falling drop is an instance of its projectile.
- **Wall** (`effects/arena-wall-view.ts`): a translucent ring that rises in 0.6 s and falls in 0.8 s. It is only a picture: gameplay stops the player and the enemies.
- **Death**: splashes all around, and a cloud in the color of the phase.
