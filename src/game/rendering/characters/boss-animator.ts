import { Vector4 } from '@babylonjs/core/Maths/math.vector.js';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh.js';
import type { BossAttackPresentation, BossPresentation } from '../../gameplay/enemies/boss/boss-presentation.interface';
import { applyPose, createPose, poseKeys, type Pose } from './body-pose';
import { jellyKind } from './jelly-plugin';

// Amounts are ratios of the shape at rest, heights and distances are world units, leans are model units,
// durations are seconds, frequencies are turns per second and angles are radians.

const sleep = { height: 0.72, breath: 0.04, frequency: 0.2 };
const waking = { stretch: 0.28, height: 14 };
/** By phase: the closer to its end, the more nervous. */
const breath = { squash: 0.08, frequency: { 1: 0.4, 2: 0.7, 3: 1.2 } };
/** The top of the body slowly circles around its base. */
const sway = { distance: 0.3, frequency: { 1: 0.22, 2: 0.36, 3: 0.6 } };
const tremble = { distance: 3, frequency: 14 };
const roarSwell = 0.12;
/** Swells before the first ring; each volley empties it, and it fills again. */
const ring = { swell: 0.2, crouch: 0.12 };
/** Leans back while it breathes in, then throws itself forward with each volley. */
const fan = { swell: 0.1, leanBack: 0.2, lunge: 0.3 };
const slam = {
    height: 95,
    /** Parts of the jump spent crouched, and stretched in the air. */
    crouchRatio: 0.15,
    crouch: 0.3,
    stretch: 0.2,
    /** Flattened when it lands, then back to its shape during the rest. */
    squash: 0.45,
};
/** Spins tilted, like a top. */
const spiral = { spinSpeed: 1.6, squash: 0.08, tilt: 0.07 };
const summon = { squash: 0.18, pop: 0.14 };
const rain = { stretch: 0.16, drop: 0.08 };
/** Fade of what follows each volley. */
const pulseDecay = 7;
/**
 * The body follows its next shape like a spring: below a damping of 1 it goes past it and wobbles.
 * The lean is softer than the shape, so the top of the body is always a little late.
 */
const shapeSpring = { frequency: 2.6, damping: 0.32 };
const leanSpring = { frequency: 1.7, damping: 0.2 };
/** Changes of speed given by what happens to the body, per second. */
const kicks = {
    /** A shot received: flattened and pushed back. Limited, so that a fast rifle does not shake it apart. */
    hit: { squash: 0.9, lean: 2.2, interval: 0.09 },
    /** A volley sent: pushed back by its own shots. */
    volley: { lean: 2.6 },
    landing: { lean: 4 },
};
const maxShapeSpeed = 1.6;
const maxLeanSpeed = 5;
/** Longest step of a spring: longer frames are cut, or the spring would blow up. */
const springStep = 1 / 120;
const turn = Math.PI * 2;

/** Keys that follow their target through the spring. The others are set at once: a jump follows its own curve, a tremble is quick. */
const springKeys = ['width', 'height', 'depth', 'pitch', 'roll'] as const satisfies readonly (keyof Pose)[];

interface SpringSettings {
    readonly frequency: number;
    readonly damping: number;
}

/** One step of a damped spring toward a target; returns the new value and speed. */
function stepSpring(value: number, speed: number, target: number, { frequency, damping }: SpringSettings, deltaSeconds: number) {
    const stiffness = turn * frequency;
    let remaining = deltaSeconds;
    while (remaining > 0) {
        const step = Math.min(springStep, remaining);
        speed += (stiffness * stiffness * (target - value) - 2 * damping * stiffness * speed) * step;
        value += speed * step;
        remaining -= step;
    }
    return { value, speed };
}

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/**
 * Shapes the model of the boss in code, from what gameplay says of it. Only the visual moves, never the collider.
 * Nothing is set directly: every shape is a target that the body reaches like jelly, late and with a wobble.
 */
export class BossAnimator {
    private readonly pose = createPose();
    private readonly target = createPose();
    private readonly speed = createPose();
    /** Lean of the top of the body, sideways and forward, and its target. */
    private readonly lean = { x: 0, z: 0, speedX: 0, speedZ: 0, targetX: 0, targetZ: 0 };
    private readonly jelly: Vector4;
    private time = 0;
    private spin = 0;
    private pulse = 0;
    private volleyCount = 0;
    private timeSinceHit = Infinity;
    private wasAirborne = false;

    constructor(private readonly visual: InstancedMesh, private readonly visualScale: number) {
        for (const key of poseKeys) {
            this.speed[key] = 0;
        }
        const jelly = visual.instancedBuffers[jellyKind];
        // Each instance needs its own value: the default one is shared.
        this.jelly = jelly instanceof Vector4 ? jelly.clone() : new Vector4(0, 0, 0, 0);
        visual.instancedBuffers[jellyKind] = this.jelly;
    }

    /** A shot has just hurt the boss. */
    hit() {
        if (this.timeSinceHit < kicks.hit.interval) {
            return;
        }
        this.timeSinceHit = 0;
        this.kickShape(-kicks.hit.squash);
        // The boss faces the player, so shots come from its front.
        this.lean.speedZ = clamp(this.lean.speedZ - kicks.hit.lean, maxLeanSpeed);
    }

    update(state: BossPresentation, deltaSeconds: number) {
        this.time += deltaSeconds;
        this.timeSinceHit += deltaSeconds;
        this.pulse *= Math.exp(-pulseDecay * deltaSeconds);
        if (state.volleyCount !== this.volleyCount) {
            this.volleyCount = state.volleyCount;
            this.pulse = 1;
            this.lean.speedZ = clamp(this.lean.speedZ - kicks.volley.lean, maxLeanSpeed);
        }
        this.setTarget(state);
        const isAirborne = state.attack?.kind === 'slam' && state.attack.step === 'announce';
        if (isAirborne || this.wasAirborne) {
            // A jump follows its own curve, and the landing must not be smoothed: the wobble comes after it.
            for (const key of springKeys) {
                this.pose[key] = this.target[key];
                this.speed[key] = 0;
            }
            if (!isAirborne) {
                this.lean.speedX = kicks.landing.lean * Math.sin(this.time * 7);
                this.lean.speedZ = kicks.landing.lean * Math.cos(this.time * 7);
            }
        }
        else {
            for (const key of springKeys) {
                const next = stepSpring(this.pose[key], this.speed[key], this.target[key], shapeSpring, deltaSeconds);
                this.pose[key] = next.value;
                this.speed[key] = next.speed;
            }
        }
        this.wasAirborne = isAirborne;
        this.pose.lift = this.target.lift;
        this.pose.shift = this.target.shift;
        this.updateLean(deltaSeconds);
        this.updateSpin(state.attack, deltaSeconds);
        applyPose(this.visual, this.pose, this.visualScale, 1, this.spin);
    }

    private updateLean(deltaSeconds: number) {
        const { lean } = this;
        const sideways = stepSpring(lean.x, lean.speedX, lean.targetX, leanSpring, deltaSeconds);
        const forward = stepSpring(lean.z, lean.speedZ, lean.targetZ, leanSpring, deltaSeconds);
        lean.x = sideways.value;
        lean.speedX = sideways.speed;
        lean.z = forward.value;
        lean.speedZ = forward.speed;
        this.jelly.x = lean.x;
        this.jelly.y = lean.z;
    }

    private setTarget({ motion, motionProgress, phase, attack }: BossPresentation) {
        const { target, lean } = this;
        target.lift = target.shift = target.pitch = target.roll = 0;
        lean.targetX = lean.targetZ = 0;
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
            const angle = turn * sway.frequency[phase] * this.time;
            lean.targetX = sway.distance * Math.sin(angle);
            lean.targetZ = sway.distance * Math.cos(angle);
        }
    }

    private setAttack({ kind, step, progress }: BossAttackPresentation) {
        const { target, pulse } = this;
        const isAnnounced = step === 'announce';
        const easedProgress = 1 - (1 - progress) ** 2;
        const remaining = 1 - progress;
        switch (kind) {
            case 'ring':
                if (isAnnounced) {
                    // Gathers itself low, then swells.
                    this.stretch(1 - ring.crouch * Math.sin(Math.PI * progress));
                    this.scale(1 + ring.swell * easedProgress);
                }
                else {
                    this.swell(1 + ring.swell * (1 - pulse) * remaining);
                }
                break;
            case 'fan':
                this.swell(1 + fan.swell * (isAnnounced ? easedProgress : (1 - pulse) * remaining));
                target.pitch = isAnnounced ? -fan.leanBack * easedProgress : fan.lunge * pulse - fan.leanBack * (1 - pulse) * remaining;
                break;
            case 'slam':
                if (isAnnounced) {
                    this.setJump(progress);
                }
                else {
                    this.stretch(1 - slam.squash * remaining ** 2);
                }
                break;
            case 'spiral':
                this.stretch(1 - spiral.squash * (isAnnounced ? easedProgress : remaining));
                // The tilt turns with the body.
                target.pitch = spiral.tilt * (isAnnounced ? easedProgress : Math.min(1, remaining * 4));
                break;
            case 'summon':
                // Presses itself down, then springs up as its servants come out.
                this.stretch(isAnnounced ? 1 - summon.squash * easedProgress : 1 + summon.pop * remaining);
                this.tremble(isAnnounced ? progress : 0);
                break;
            case 'rain':
                // Rises to throw, then drops back.
                this.stretch(isAnnounced ? 1 + rain.stretch * easedProgress : 1 - rain.drop * remaining);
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
        this.spin = Math.abs(this.spin - rest) < 0.001 ? 0 : this.spin + (rest - this.spin) * (1 - Math.exp(-7 * deltaSeconds));
    }

    private tremble(strength: number) {
        this.target.shift = strength * tremble.distance * Math.sin(turn * tremble.frequency * this.time);
    }

    /** Changes the speed of the height, and of the width the other way: flattened when negative. */
    private kickShape(heightSpeed: number) {
        this.speed.height = clamp(this.speed.height + heightSpeed, maxShapeSpeed);
        this.speed.width = clamp(this.speed.width - heightSpeed / 2, maxShapeSpeed);
        this.speed.depth = clamp(this.speed.depth - heightSpeed / 2, maxShapeSpeed);
    }

    /** Changes the height and keeps the volume. */
    private stretch(height: number) {
        this.target.height = height;
        this.target.width = this.target.depth = 1 / Math.sqrt(height);
    }

    private swell(size: number) {
        this.target.width = this.target.height = this.target.depth = size;
    }

    /** Multiplies the shape already set. */
    private scale(size: number) {
        this.target.width *= size;
        this.target.height *= size;
        this.target.depth *= size;
    }
}
