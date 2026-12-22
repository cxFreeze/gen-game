export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns null when the entry is missing or unreadable, or when storage is unavailable. */
export function readStoredObject(key: string): Record<string, unknown> | null {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
        return isRecord(value) ? value : null;
    }
    catch {
        return null;
    }
}

/** Does nothing when storage is unavailable or full: the game goes on without saving. */
export function writeStoredObject(key: string, value: object) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    }
    catch {
        // Private browsing may block storage.
    }
}
