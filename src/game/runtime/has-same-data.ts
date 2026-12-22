function isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null;
}

/** Compares plain data (primitives, arrays, objects) by content. */
export function hasSameData(a: unknown, b: unknown): boolean {
    if (a === b) {
        return true;
    }
    if (!isObject(a) || !isObject(b)) {
        return false;
    }
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length
        && keys.every(key => hasSameData(Reflect.get(a, key), Reflect.get(b, key)));
}
