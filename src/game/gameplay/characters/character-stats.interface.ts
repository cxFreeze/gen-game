export interface CharacterStats {
    /** Maximum health. */
    health: number;
    damage: number;
    /** World units per second, divided by 30. */
    speed: number;
    /** Shots per second. */
    fireRate: number;
    /** World units per second, divided by 30. */
    projectileSpeed: number;
    range: number;
}
