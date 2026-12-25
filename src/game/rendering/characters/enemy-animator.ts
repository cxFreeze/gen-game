import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { EnemyAppearance, EnemyAttackPresentation, EnemyPresentation } from '../../gameplay/enemies/enemy-presentation.interface';
import type { EnemyAsset } from '../../gameplay/world/asset-types.interface';
import { Random } from '../../math/random';
import { applyPose, createPose, poseKeys } from './body-pose';

// Amounts are ratios of the shape at rest, heights and distances are world units (elites multiply them by their scale),
// durations are seconds, frequencies are turns per second and angles are radians.

const breath = { squash: 0.03, duration: 2.6 };

interface HopSettings {
    /** Ground covered by one hop: the shorter, the quicker the hops. */
    readonly stride: number;
    readonly height: number;
    readonly squash: number;
    readonly stretch: number;
}

const hops: Readonly<Record<EnemyAsset, HopSettings>> = {
    blob: { stride: 15, height: 3, squash: 0.18, stretch: 0.12 },
    hopper: { stride: 24, height: 7, squash: 0.25, stretch: 0.22 },
    spitter: { stride: 17, height: 2.5, squash: 0.14, stretch: 0.1 },
    spiker: { stride: 11, height: 1.2, squash: 0.1, stretch: 0.05 },
    lancer: { stride: 20, height: 3, squash: 0.1, stretch: 0.08 },
    brute: { stride: 23, height: 2, squash: 0.09, stretch: 0.04 },
};
/** Part of a hop spent squashed on the ground. */
const hopGroundRatio = 0.35;
/** Hops per second. */
const minHopRate = 0.7;
const maxHopRate = 3.5;
/** The hops of an enemy are up to this much quicker or slower than those of its type. */
const hopRateVariation = 0.08;

const alertJump = { stretch: 0.2, height: 4, durationRatio: 0.7 };
const stun = { squash: 0.25, roll: 0.12, pitch: 0.06, frequency: 0.7 };

/** Largest shape of each announcement. */
const shotSwell = 0.08;
const burstSwell = 0.2;
/** A salvo throbs while it gets ready, and swells again before each of its rings. */
const salvoSwell = { size: 0.26, beats: 3, depth: 0.6 };
const leapSquash = 0.35;
/** The body stretches during the first part of the aim, then freezes. */
const snipeTension = { stretch: 0.12, durationRatio: 0.35 };
const chargeTremble = { distance: 2, frequency: 14, squash: 0.08 };

const leapPose = { stretch: 0.3, height: 9, pitch: 0.15 };
const chargePose = { stretch: 0.16, height: 0, pitch: 0.06 };

const fadeDuration = 0.12;
/** Springs that bring the body from its last shape to the next one: the higher the damping, the smaller the overshoot. */
const releaseSpring = { frequency: 5, damping: 9 };
const dashSpring = { frequency: 4, damping: 11 };
const landingSpring = { frequency: 2.5, damping: 9 };

type AnimationMode = 'rest' | 'hop' | 'alert' | 'stunned' | 'windup' | 'release' | 'dash' | 'landing';

const turn = Math.PI * 2;

function isDash(attack: EnemyAttackPresentation) {
    return attack.kind === 'leap' || attack.kind === 'charge';
}

/**
 * Shapes the model of an enemy in code, from what gameplay says of it. Only the visual moves, never the collider.
 * A change of mode starts from the shape of the last frame, so the body never jumps from one shape to another.
 */
export class EnemyAnimator {
    private readonly pose = createPose();
    private readonly target = createPose();
    private readonly start = createPose();
    private readonly hop: HopSettings;
    private readonly size: number;
    private readonly hopRateRatio: number;
    private mode: AnimationMode = 'rest';
    private modeTime = 0;
    private volleyCount = 0;
    private breathPhase: number;
    private hopPhase: number;

    constructor(private readonly visual: AbstractMesh, private readonly visualScale: number, name: string, { type, scale }: EnemyAppearance) {
        this.hop = hops[type];
        this.size = scale;
        // Members of a group do not move as one.
        this.breathPhase = Random.randomRange(`${name}-breath`, 0, 1);
        this.hopPhase = Random.randomRange(`${name}-hop`, 0, 1);
        this.hopRateRatio = Random.randomRange(`${name}-hop-rate`, 1 - hopRateVariation, 1 + hopRateVariation);
    }

    update(state: EnemyPresentation, deltaSeconds: number) {
        const mode = this.getMode(state);
        const volleyCount = state.attack?.volleyCount ?? 0;
        // Each ring of a salvo springs the body again.
        const hasFiredAgain = mode === 'release' && volleyCount > this.volleyCount;
        this.volleyCount = volleyCount;
        if (mode === this.mode && !hasFiredAgain) {
            this.modeTime += deltaSeconds;
        }
        else {
            this.mode = mode;
            this.modeTime = 0;
            for (const key of poseKeys) {
                this.start[key] = this.pose[key];
            }
        }
        this.breathPhase = (this.breathPhase + deltaSeconds / breath.duration) % 1;
        this.setTarget(state, deltaSeconds);
        const startWeight = this.getStartWeight();
        for (const key of poseKeys) {
            this.pose[key] = this.target[key] + (this.start[key] - this.target[key]) * startWeight;
        }
        applyPose(this.visual, this.pose, this.visualScale, this.size);
    }

    private getMode({ motion, attack }: EnemyPresentation): AnimationMode {
        if (attack) {
            switch (attack.phase) {
                case 'windup':
                    return 'windup';
                case 'strike':
                    return isDash(attack) ? 'dash' : 'release';
                case 'recover':
                    // The release of a shot goes on during the rest that follows.
                    return isDash(attack) ? 'landing' : 'release';
            }
        }
        switch (motion) {
            case 'moving':
                return 'hop';
            case 'idle':
                return 'rest';
            default:
                return motion;
        }
    }

    /** Part of the shape that started the mode still visible; springs go below 0, which overshoots the target. */
    private getStartWeight() {
        switch (this.mode) {
            case 'release':
                return this.getSpring(releaseSpring);
            case 'dash':
                return this.getSpring(dashSpring);
            case 'landing':
                return this.getSpring(landingSpring);
            default: {
                const progress = Math.min(1, this.modeTime / fadeDuration);
                return 1 - progress * progress * (3 - 2 * progress);
            }
        }
    }

    private getSpring({ frequency, damping }: typeof releaseSpring) {
        return Math.exp(-damping * this.modeTime) * Math.cos(turn * frequency * this.modeTime);
    }

    private setTarget(state: EnemyPresentation, deltaSeconds: number) {
        const { target } = this;
        target.lift = 0;
        target.shift = 0;
        target.pitch = 0;
        target.roll = 0;
        switch (this.mode) {
            case 'hop':
                this.setHop(state.movementSpeed, deltaSeconds);
                break;
            case 'alert': {
                const jump = Math.sin(Math.PI * Math.min(1, state.motionProgress / alertJump.durationRatio));
                this.stretch(1 + alertJump.stretch * jump);
                target.lift = alertJump.height * jump;
                break;
            }
            case 'stunned':
                this.stretch(1 - stun.squash);
                target.roll = stun.roll * Math.sin(turn * stun.frequency * this.modeTime);
                target.pitch = stun.pitch * Math.cos(turn * stun.frequency * this.modeTime);
                break;
            case 'windup':
                if (state.attack) {
                    this.setWindup(state.attack);
                }
                break;
            case 'dash':
                if (state.attack) {
                    this.setDash(state.attack);
                }
                break;
            default:
                if (state.attack && state.attack.nextVolleyProgress > 0) {
                    this.swell(1 + salvoSwell.size * state.attack.nextVolleyProgress ** 2);
                }
                else {
                    this.stretch(1 - breath.squash * (0.5 + 0.5 * Math.sin(turn * this.breathPhase)));
                }
        }
    }

    /** Squashed on the ground, then stretched in the air. */
    private setHop(movementSpeed: number, deltaSeconds: number) {
        const { stride, height, squash, stretch } = this.hop;
        const rate = Math.max(minHopRate, Math.min(maxHopRate, movementSpeed / stride)) * this.hopRateRatio;
        this.hopPhase = (this.hopPhase + rate * deltaSeconds) % 1;
        if (this.hopPhase < hopGroundRatio) {
            this.stretch(1 - squash * Math.sin(Math.PI * this.hopPhase / hopGroundRatio));
            return;
        }
        const flight = (this.hopPhase - hopGroundRatio) / (1 - hopGroundRatio);
        this.stretch(1 + stretch * Math.sin(Math.PI * flight));
        this.target.lift = height * 4 * flight * (1 - flight);
    }

    private setWindup({ kind, progress }: EnemyAttackPresentation) {
        const easedProgress = 1 - (1 - progress) ** 2;
        switch (kind) {
            case 'shot':
                this.swell(1 + shotSwell * easedProgress);
                break;
            case 'fan':
            case 'ring':
                this.swell(1 + burstSwell * easedProgress);
                break;
            case 'salvo': {
                // The last beat is at its highest when the first ring leaves.
                const beat = 0.5 - 0.5 * Math.cos(Math.PI * (2 * salvoSwell.beats - 1) * progress);
                this.swell(1 + salvoSwell.size * easedProgress * (1 - salvoSwell.depth * (1 - beat)));
                break;
            }
            case 'leap':
                this.stretch(1 - leapSquash * easedProgress);
                break;
            case 'snipe':
                this.stretch(1 + snipeTension.stretch * Math.min(1, progress / snipeTension.durationRatio));
                break;
            case 'charge':
                this.stretch(1 - chargeTremble.squash * easedProgress);
                this.target.shift = chargeTremble.distance * progress * Math.sin(turn * chargeTremble.frequency * this.modeTime);
                break;
        }
    }

    /** Stretched forward: the body faces the way it rushes. */
    private setDash({ kind, progress }: EnemyAttackPresentation) {
        const { stretch, height, pitch } = kind === 'leap' ? leapPose : chargePose;
        const { target } = this;
        target.depth = 1 + stretch;
        target.width = target.height = 1 / Math.sqrt(target.depth);
        target.lift = height * Math.sin(Math.PI * progress);
        target.pitch = pitch;
    }

    /** Changes the height and keeps the volume. */
    private stretch(height: number) {
        this.target.height = height;
        this.target.width = this.target.depth = 1 / Math.sqrt(height);
    }

    private swell(size: number) {
        this.target.width = this.target.height = this.target.depth = size;
    }
}
