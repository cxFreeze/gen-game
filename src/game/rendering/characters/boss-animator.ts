import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh.js';
import type { BossAttackPresentation, BossPresentation } from '../../gameplay/enemies/boss/boss-presentation.interface';
import { applyPose, createPose, poseKeys } from './body-pose';

// Amounts are ratios of the shape at rest, heights and distances are world units,
// durations are seconds, frequencies are turns per second and angles are radians.

const sleep = { height: 0.72, breath: 0.03, frequency: 0.2 };
const waking = { stretch: 0.28, height: 14 };
/** By phase: the closer to its end, the more nervous. */
const breath = { squash: 0.035, frequency: { 1: 0.4, 2: 0.7, 3: 1.2 } };
const tremble = { distance: 3, frequency: 14 };
const roarSwell = 0.12;
const ring = { swell: 0.22, pulse: 0.1 };
const fan = { pitch: 0.3, pulse: 0.08 };
const slam = {
    height: 95,
    /** Parts of the jump spent crouched, and stretched in the air. */
    crouchRatio: 0.15,
    crouch: 0.3,
    stretch: 0.2,
    /** Flattened when it lands, then back to its shape during the rest. */
    squash: 0.45,
};
const spiral = { spinSpeed: 1.6, squash: 0.08 };
const summonSquash = 0.15;
const rainStretch = 0.14;
/** Fade of the swelling that goes with each volley. */
const pulseDecay = 9;
/** How fast the body follows its next shape. */
const followRate = 14;
const turn = Math.PI * 2;

/** Shapes the model of the boss in code, from what gameplay says of it. Only the visual moves, never the collider. */
export class BossAnimator {
    private readonly pose = createPose();
    private readonly target = createPose();
    private time = 0;
    private spin = 0;
    private pulse = 0;
    private volleyCount = 0;
    /** The landing must not be smoothed. */
    private wasAirborne = false;

    constructor(private readonly visual: AbstractMesh, private readonly visualScale: number) {}

    update(state: BossPresentation, deltaSeconds: number) {
        this.time += deltaSeconds;
        this.pulse *= Math.exp(-pulseDecay * deltaSeconds);
        if (state.volleyCount !== this.volleyCount) {
            this.volleyCount = state.volleyCount;
            this.pulse = 1;
        }
        this.setTarget(state);
        const isAirborne = state.attack?.kind === 'slam' && state.attack.step === 'announce';
        // A jump follows its own curve.
        const weight = isAirborne || this.wasAirborne ? 1 : 1 - Math.exp(-followRate * deltaSeconds);
        this.wasAirborne = isAirborne;
        for (const key of poseKeys) {
            this.pose[key] += (this.target[key] - this.pose[key]) * weight;
        }
        // A tremble is quicker than the smoothing.
        this.pose.shift = this.target.shift;
        this.updateSpin(state.attack, deltaSeconds);
        applyPose(this.visual, this.pose, this.visualScale, 1, this.spin);
    }

    private setTarget({ motion, motionProgress, phase, attack }: BossPresentation) {
        const { target } = this;
        target.lift = target.shift = target.pitch = target.roll = 0;
        switch (motion) {
            case 'asleep':
                this.stretch(sleep.height + sleep.breath * Math.sin(turn * sleep.frequency * this.time));
                return;
            case 'waking': {
                const jump = Math.sin(Math.PI * motionProgress);
                this.stretch(1 + waking.stretch * jump);
                target.lift = waking.height * jump;
                return;
            }
            case 'changing':
                this.swell(1 + roarSwell * Math.sin(Math.PI * motionProgress));
                this.tremble(1);
                return;
        }
        if (attack) {
            this.setAttack(attack);
        }
        else {
            this.stretch(1 - breath.squash * (0.5 + 0.5 * Math.sin(turn * breath.frequency[phase] * this.time)));
        }
    }

    private setAttack({ kind, step, progress }: BossAttackPresentation) {
        const { target } = this;
        const isAnnounced = step === 'announce';
        const easedProgress = 1 - (1 - progress) ** 2;
        switch (kind) {
            case 'ring':
                this.swell(1 + (isAnnounced ? ring.swell * easedProgress : ring.pulse * this.pulse));
                break;
            case 'fan':
                this.swell(1 + fan.pulse * this.pulse);
                target.pitch = fan.pitch * (isAnnounced ? easedProgress : 1 - progress);
                break;
            case 'slam':
                if (isAnnounced) {
                    this.setJump(progress);
                }
                else {
                    this.stretch(1 - slam.squash * (1 - progress) ** 2);
                }
                break;
            case 'spiral':
                this.stretch(1 - spiral.squash * (isAnnounced ? easedProgress : 1 - progress));
                break;
            case 'summon':
                this.stretch(1 - summonSquash * (isAnnounced ? easedProgress : 1 - progress));
                this.tremble(isAnnounced ? progress : 0);
                break;
            case 'rain':
                this.stretch(1 + rainStretch * (isAnnounced ? easedProgress : 1 - progress));
                this.tremble(isAnnounced ? 0.5 : 0);
                break;
        }
    }

    private setJump(progress: number) {
        const { crouchRatio, crouch, stretch, height } = slam;
        if (progress < crouchRatio) {
            this.stretch(1 - crouch * Math.sin(Math.PI * progress / crouchRatio));
            return;
        }
        const flight = (progress - crouchRatio) / (1 - crouchRatio);
        this.stretch(1 + stretch * Math.sin(Math.PI * flight));
        this.target.lift = height * 4 * flight * (1 - flight);
    }

    /** Turns quicker and quicker, then at full speed, and ends on the nearest whole turn. */
    private updateSpin(attack: BossAttackPresentation | null, deltaSeconds: number) {
        if (attack?.kind === 'spiral') {
            this.spin += turn * spiral.spinSpeed * deltaSeconds * (attack.step === 'announce' ? attack.progress : 1);
            return;
        }
        const rest = Math.round(this.spin / turn) * turn;
        this.spin = Math.abs(this.spin - rest) < 0.001 ? 0 : this.spin + (rest - this.spin) * (1 - Math.exp(-followRate * deltaSeconds / 2));
    }

    private tremble(strength: number) {
        this.target.shift = strength * tremble.distance * Math.sin(turn * tremble.frequency * this.time);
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
