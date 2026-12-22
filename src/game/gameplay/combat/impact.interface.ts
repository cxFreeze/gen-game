/**
 * Something heavy enough to be felt, for the rendering to stress.
 * `charge` is a charge that ends on the player or on an obstacle, and `player-hit` any hit that the player takes.
 */
export type Impact = 'slam' | 'charge' | 'explosion' | 'player-hit';
