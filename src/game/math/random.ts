/** Returns a number in [0, 1), like Math.random. */
export type RandomSource = () => number;

export abstract class Random {

    private static _seed: string;
    static get seed(): string {
        return this._seed;
    }

    static setSeed(seed: string) {
        Random._seed = seed;
    }

    private static cyrb128(str: string): number[] {
        let h1 = 1779033703, h2 = 3144134277,
            h3 = 1013904242, h4 = 2773480762;
        for (let i = 0, k; i < str.length; i++) {
            k = str.charCodeAt(i);
            h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
            h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
            h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
            h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
        }
        h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
        h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
        h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
        h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        h1 ^= (h2 ^ h3 ^ h4), h2 ^= h1, h3 ^= h1, h4 ^= h1;
        return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
    }

    private static sfc32(a: number, b: number, c: number, d: number): number {
        a |= 0; b |= 0; c |= 0; d |= 0;
        const t = (a + b | 0) + d | 0;
        d = d + 1 | 0;
        a = b ^ b >>> 9;
        b = c + (c << 3) | 0;
        c = (c << 21 | c >>> 11);
        c = c + t | 0;
        return (t >>> 0) / 4294967296;
    }

    private static seededRand(input: string) {
        const seed = Random.cyrb128(input + this._seed);
        return this.sfc32(seed[0], seed[1], seed[2], seed[3]);
    }

    static randomNumber(input: string): number {
        return Math.round(this.seededRand(input) * 100);
    }

    /** Returns an index in [0, length), evenly distributed and always the same for a given input. */
    static pickIndex(input: string, length: number): number {
        return Math.floor(this.seededRand(input) * length);
    }

    /** Returns a number in [min, max), always the same for a given input. */
    static randomRange(input: string, min: number, max: number): number {
        return min + this.seededRand(input) * (max - min);
    }

    static randomBool(input: string, probability: number): boolean {
        return this.seededRand(input) < probability;
    }

    /** A sequence of draws that is always the same for a seed and a name. */
    static createSource(name: string): RandomSource {
        let count = 0;
        return () => this.seededRand(`${name}/${count++}`);
    }

    /** Returns an integer between two bounds, both included. */
    static drawInteger(random: RandomSource, min: number, max: number): number {
        return min + Math.floor(random() * (max - min + 1));
    }

    /** Draws one of the choices, in proportion to their weights; null when no weight is positive. */
    static drawWeighted<Value>(random: RandomSource, choices: ReadonlyArray<{ readonly value: Value, readonly weight: number }>): Value | null {
        const candidates = choices.filter(({ weight }) => weight > 0);
        let remaining = random() * candidates.reduce((total, { weight }) => total + weight, 0);
        for (const { value, weight } of candidates) {
            remaining -= weight;
            if (remaining < 0) {
                return value;
            }
        }
        return candidates.at(-1)?.value ?? null;
    }
}



