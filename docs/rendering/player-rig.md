# Player rig

`PlayerRig` (`src/game/rendering/characters/player-rig.ts`) aims the torso, the head and the rifle on top of the `Idle` and `Running` animations. Gameplay decides the directions; the rig only shows them. Its settings are the constants at the top of the file.

## Rifle in the hand

`attachRifle(rifle, playerMesh)` is used by the game and by the main menu.

- `rifle.attachToBone(bone, playerMesh)` combines the rifle's transform, the bone and the player's mesh. Parenting the rifle to the glTF node of the bone would lose the position, rotation and scale of the cloned mesh.
- `riflePosition` and `rifleRotation` place the rifle in the space of `mixamorig:RightHand`.
- The rifle is therefore not a child of the player's mesh: the rig hides it with the player (blinking, death, debug) and disposes it.
- `muzzlePosition` is the position of the `Muzzle` node of `rifle.glb`. Update it if the model changes.

## Accessories

`RifleAccessories` (`rendering/characters/rifle-accessories.ts`) shows what some items add to the rifle, listed by `PlayerPresentation.rifleAccessories`:

| Accessory | Item |
|---|---|
| Second barrel, along the first one | `twin-barrel` |
| Scope, above the sight | `long-barrel` |
| Canister on the left side: orange, green or light blue | `ember-rounds`, `venom-rounds`, `frost-rounds`; only the last element obtained |

- They are boxes and tubes with eight sides, built in code in the space of the rifle. Each accessory is one mesh with vertex colors, and all share one material.
- They are created once with the rifle, then shown or hidden. As the visibility of a mesh does not pass to its children, the rig hides them with the rifle. It also disposes them.
- They cast no shadow, and nothing else depends on them: the muzzle does not move.
- A change of `rifle.glb` requires a check of their positions, at the top of the file.

## Torso and head

The bones of a glTF skeleton copy linked `TransformNode`s, which the animations write. On each frame:

1. Before the animations, the rig restores the pose they gave, so that blending never starts from an aimed pose.
2. After the animations (`onAfterAnimationsObservable`) and before the skeleton is computed, it turns the nodes.

Rotations are around the model's vertical axis, converted to the space of each bone's parent. They do not rely on the axes of the bones.

- **Torso** (`Spine`, `Spine1`, `Spine2`, one third each): turns toward the aim while the trigger is held and 0.4 s after, never past the firing arc. When a shot leaves, it takes its final angle at once.
- **Head** (`Neck`, `Head`, one half each): always turns toward the aim, up to 70° from the body.
- During a roll, both come back to the animation.

## Shot

- The projectile starts at the muzzle. `getMuzzlePosition(direction)` turns the current muzzle around the body by the angle the torso still has to cover, so the first shot is right even before the torso is drawn aiming.
- The obstacle ray stays near the ground, and first checks the space between the body and the muzzle: a player standing against a wall cannot shoot through it.
- Recoil: the rifle moves back along its barrel and the torso tilts by 4°, then both return within 0.12 s.
- `MuzzleFlash` (`rendering/effects/muzzle-flash.ts`) shows an octahedron at the muzzle for 0.05 s, and for one drawn frame at least.

## Aim line

`PlayerView` draws it from the muzzle while the trigger is held: bright red and as long as the range when the shot is possible; pale gray, shorter, thinner and stopped at the limit of the arc otherwise. Each look has its own unlit material (`aimLook`, `blockedAimLook`). It is hidden during a roll.

## Roll

The `Roll` animation is played once, at the speed that makes it last as long as the gameplay roll, with a faster blending than the other animations.

## Passing through enemies

Enemies are in their own collision group (`enemyCollisionGroup`). `setPassingThroughEnemies(true)` removes this group from the player's collision mask; the scenery keeps the default group and still blocks.
