/** Placement rules of one item variant; its name seeds the random placement values. */
export interface PlacementAsset {
    readonly name: string;
    readonly safeZone: number;
    readonly displacementRatio: number;
    readonly sizeRatio: number;
    readonly maxVerticalDisplacement: number;
}
