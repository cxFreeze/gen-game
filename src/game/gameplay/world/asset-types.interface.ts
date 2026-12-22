export type BiomeAssetType = 'ground' | 'tree' | 'rock' | 'flower' | 'grass';
export type Biome3DAssetType = Exclude<BiomeAssetType, 'grass'>;
export type ZoneAssetType = 'ground' | 'plazaGround' | 'house' | 'center' | 'tower' | 'rock'
    | 'bell' | 'cauldron' | 'anvil' | 'telescope' | 'spikeRock';
export type WorldAsset = 'player' | 'fence' | 'ocean' | 'eliteCrown';
export type EnemyAsset = 'blob' | 'hopper' | 'spitter' | 'spiker' | 'lancer' | 'brute';
export type BossAsset = 'kingBlob';
export type WeaponAsset = 'rifle';
export type PickupAsset = 'crystal' | 'heart' | 'heartContainer' | 'shield' | 'chestWood' | 'chestIron' | 'chestGold';
