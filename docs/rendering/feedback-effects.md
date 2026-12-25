# Feedback effects

Short effects that stress what happens. They change no rule.

## Sparks

`ImpactEffects` (`rendering/effects/impact-effects.ts`) plays every burst. It reuses at most 16 particle systems, so a burst creates neither a texture nor a material.

| When | Color | Reach |
|---|---|---|
| A projectile hits | Projectile | 12 |
| `explosive-tips` | Projectile | Radius of the explosion |
| A pickup is collected | Violet crystals, red hearts, blue shield | 9 |
| A chest opens | Chest (brown, gray-blue or gold), around a smaller pale burst | 34 and 18 |
| The boss lands, a drop falls, the boss bursts | Boss projectile | See `boss-view.ts` |

## Drawing order

Every particle system, sparks and death clouds alike, goes through `drawAboveGrounds` (`rendering/effects/particle-layer.ts`). Roads, soft grounds, ground marks and the arena wall are transparent, and Babylon draws the particles of a rendering group before its transparent meshes: those would cover the particles. Particles are therefore alone in the next rendering group, which keeps the depth of the world: trees, houses and characters still hide the particles behind them.

The muzzle flash is an opaque mesh, so it does not need it.

## Camera shake

Gameplay reports what is heavy enough to be felt, as an `Impact` (`gameplay/combat/impact.interface.ts`). `Game.update` returns those of the frame, and `WorldView.present` gives them to `CameraShake` (`rendering/camera/camera-shake.ts`).

| Impact | When | Amplitude | Duration |
|---|---|---|---|
| `slam` | The boss lands | 4 | 0.25 s |
| `charge` | The charge of a brute ends on the player or on an obstacle | 3 | 0.22 s |
| `player-hit` | The player takes a hit, even absorbed by the shield | 2 | 0.18 s |
| `explosion` | A projectile with `explosive-tips` explodes | 1 | 0.15 s |

- Amplitudes are in world units and fade out to zero.
- Shakes never add up: a new one replaces the current one only when it is stronger than what is left of it.
- The camera is placed again from the player's position on every frame, then shifted. Nothing of a shake lasts.
- The camera only moves along the ground and does not turn. The aim comes from the position of the pointer on the screen, so a shake does not change it.
- There is no shake while the camera flies in at the start.
