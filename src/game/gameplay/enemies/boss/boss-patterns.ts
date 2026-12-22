import type { RandomSource } from '../../../math/random';
import { bossConfig, type BossPhase } from './boss-config';
import type { BossAttackKind } from './boss-presentation.interface';

/** Something that an attack does at a given time. */
export type BossAction =
    /** One projectile per angle; aimed angles are relative to the direction of the player at that time. */
    | { readonly type: 'volley', readonly angles: readonly number[], readonly isAimed: boolean, readonly speed: number }
    | { readonly type: 'jump' }
    | { readonly type: 'summon' }
    | { readonly type: 'drop', readonly isCentered: boolean };

export interface TimedBossAction {
    readonly time: number;
    readonly action: BossAction;
}

/** An attack from its announcement to its end, in milliseconds. */
export interface BossPattern {
    readonly kind: BossAttackKind;
    readonly announcement: number;
    readonly duration: number;
    /** In chronological order. */
    readonly actions: readonly TimedBossAction[];
}

const { attacks } = bossConfig;
const turn = 2 * Math.PI;

export const bossAttackKinds: readonly BossAttackKind[] = ['ring', 'fan', 'slam', 'spiral', 'summon', 'rain'];

const attacksByPhase: Readonly<Record<BossPhase, readonly BossAttackKind[]>> = {
    1: ['ring', 'fan', 'slam'],
    2: ['ring', 'fan', 'slam', 'spiral', 'summon'],
    3: ['ring', 'fan', 'slam', 'spiral', 'summon', 'rain'],
};

export function isBossAttackKind(kind: string): kind is BossAttackKind {
    return bossAttackKinds.some(known => known === kind);
}

/** Draws an attack of the phase, never the same twice in a row. */
export function pickBossAttack(phase: BossPhase, previous: BossAttackKind | null, canSummon: boolean, random: RandomSource): BossAttackKind {
    const candidates = attacksByPhase[phase].filter(kind => kind !== previous && (kind !== 'summon' || canSummon));
    return candidates[Math.floor(random() * candidates.length)];
}

/** Evenly spread all around, from a first angle. */
export function getRingAngles(count: number, firstAngle = 0): number[] {
    return Array.from({ length: count }, (_, index) => firstAngle + index * turn / count);
}

export function createBossPattern(kind: BossAttackKind, phase: BossPhase, random: RandomSource): BossPattern {
    switch (kind) {
        case 'ring':
            return createRing(random);
        case 'fan':
            return createFan();
        case 'slam':
            return createSlam(phase);
        case 'spiral':
            return createSpiral(phase, random);
        case 'summon': {
            const { announcement, recovery } = attacks.summon;
            return { kind, announcement, duration: announcement + recovery, actions: [{ time: announcement, action: { type: 'summon' } }] };
        }
        case 'rain':
            return createRain();
    }
}

function createRing(random: RandomSource): BossPattern {
    const { announcement, count, interval, projectiles, speed, recovery } = attacks.ring;
    const firstAngle = random() * turn;
    const halfStep = turn / projectiles / 2;
    return {
        kind: 'ring',
        announcement,
        duration: announcement + (count - 1) * interval + recovery,
        actions: Array.from({ length: count }, (_, index) => ({
            time: announcement + index * interval,
            action: { type: 'volley', angles: getRingAngles(projectiles, firstAngle + index * halfStep), isAimed: false, speed },
        })),
    };
}

function createFan(): BossPattern {
    const { announcement, count, interval, projectiles, angle, speed, recovery } = attacks.fan;
    const angles = Array.from({ length: projectiles }, (_, index) => angle * (index / (projectiles - 1) - 0.5));
    return {
        kind: 'fan',
        announcement,
        duration: announcement + (count - 1) * interval + recovery,
        actions: Array.from({ length: count }, (_, index) => ({
            time: announcement + index * interval,
            action: { type: 'volley', angles, isAimed: true, speed },
        })),
    };
}

/** The wave of each landing belongs to the jump itself. */
function createSlam(phase: BossPhase): BossPattern {
    const { announcement, recovery, jumps } = attacks.slam;
    const jumpDuration = announcement + recovery;
    return {
        kind: 'slam',
        announcement,
        duration: jumps[phase] * jumpDuration,
        actions: Array.from({ length: jumps[phase] }, (_, index) => ({ time: index * jumpDuration, action: { type: 'jump' } })),
    };
}

function createSpiral(phase: BossPhase, random: RandomSource): BossPattern {
    const { announcement, duration, interval, turnSpeed, speed, arms, reversal, recovery } = attacks.spiral;
    const firstAngle = random() * turn;
    const side = random() < 0.5 ? -1 : 1;
    const turnsBackAt = reversal[phase] ?? duration;
    return {
        kind: 'spiral',
        announcement,
        duration: announcement + duration + recovery,
        actions: Array.from({ length: Math.round(duration / interval) }, (_, index) => {
            const time = index * interval;
            // After the reversal, the arms go back over their own way.
            const turnTime = time <= turnsBackAt ? time : 2 * turnsBackAt - time;
            const angles = getRingAngles(arms[phase], firstAngle + side * turnSpeed * turnTime / 1000);
            return { time: announcement + time, action: { type: 'volley', angles, isAimed: false, speed } };
        }),
    };
}

/** The circles are the announcement: the attack goes on until the last drop has fallen. */
function createRain(): BossPattern {
    const { count, duration, fallDelay, aimedEvery } = attacks.rain;
    const interval = duration / count;
    return {
        kind: 'rain',
        announcement: fallDelay,
        duration: (count - 1) * interval + fallDelay,
        actions: Array.from({ length: count }, (_, index) => ({
            time: index * interval,
            action: { type: 'drop', isCentered: index % aimedEvery === 0 },
        })),
    };
}
