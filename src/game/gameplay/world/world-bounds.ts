export interface WorldSize {
    length: number;
    height: number;
}

export function isInWorldBounds(x: number, y: number, worldSize: WorldSize): boolean {
    const halfLength = worldSize.length / 2;
    const halfHeight = worldSize.height / 2;
    return x < halfLength && x > -halfLength && y < halfHeight && y > -halfHeight;
}

export function isInChunkBounds(
    bounds: { minX: number, maxX: number, minY: number, maxY: number },
    chunkX: number, chunkY: number, chunkSize: number,
): boolean {
    const halfSize = chunkSize / 2;
    return bounds.minX > chunkX - halfSize && bounds.maxX < chunkX + halfSize
        && bounds.minY > chunkY - halfSize && bounds.maxY < chunkY + halfSize;
}
