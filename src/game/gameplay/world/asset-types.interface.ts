export type BiomeAssetType = 'ground' | 'tree' | 'rock' | 'flower' | 'grass';
export type Biome3DAssetType = Exclude<BiomeAssetType, 'grass'>;
export type ZoneAssetType = 'ground' | 'plazaGround' | 'house' | 'center' | 'tower' | 'rock';
export type WorldAsset = 'player' | 'fence' | 'ocean';
export type EnemyAsset = 'blob' | 'hopper' | 'spitter' | 'spiker' | 'lancer' | 'brute';
export type WeaponAsset = 'rifle';
