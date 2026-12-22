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
- `ImpactEffects` (`effects/impact-effects.ts`) keeps up to 16 particle systems and reuses them; beyond, a new impact takes over the oldest. All share the flare texture, and take the color of the projectile.
