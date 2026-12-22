import { distance2D, type Point2D } from '../../../math/geometry';
import { MathUtils } from '../../../math/math';
import type { Position } from '../../../math/position';
import type { RandomSource } from '../../../math/random';
import { Character } from '../../characters/character';
import { StatusEffects, type StatusCharges } from '../../combat/status-effects';
import { playerConfig } from '../../player/player-config';
import type { Projectile } from '../../projectiles/projectile';
import type { ProjectileSystem } from '../../projectiles/projectile-system';
import type { DebugBossAttack } from '../../ui/ui-snapshot.interface';
import type { Arena } from '../../world/arena';
import { enemyConfig } from '../enemy-config';
import type { EnemyTarget } from '../enemy-target.interface';
import { bossConfig, type BossPhase } from './boss-config';
import { createBossPattern, getRingAngles, pickBossAttack, type BossAction, type BossPattern } from './boss-patterns';
import type { BossAttackKind, BossAttackPresentation, BossBody, BossGroundMark, BossPresentation } from './boss-presentation.interface';

export interface BossTarget extends EnemyTarget {
    passThroughEnemies(): void;
}

/** What the boss changes outside of itself. */
export interface BossListener {
    /** Everything in flight vanishes when a phase ends. */
    clearProjectiles(): void;
    canSummon(): boolean;
    summon(): void;
    /** The boss has just hit the ground at the end of a jump. */
    onLanded(): void;
}

interface Jump {
    readonly from: Point2D;
    readonly to: Point2D;
    elapsed: number;
}

interface Drop {
    readonly position: Position;
    age: number;
}

const { attacks } = bossConfig;
const stats = {
    health: bossConfig.health,
    damage: bossConfig.projectile.damage,
    speed: 0,
    fireRate: 1,
    projectileSpeed: attacks.ring.speed / 30,
    range: bossConfig.arena.wallRadius,
};

/** The King Blob: sleeps until woken, then chains its attacks, faster and denser in each of its three phases. */
export class Boss extends Character {
    readonly hitRadius = bossConfig.hitRadius;
    private readonly status = new StatusEffects(bossConfig.resistance);
    private motion: BossPresentation['motion'] = 'asleep';
    /** Time left of the `waking` or `changing` motion. */
    private motionTime = 0;
    private currentPhase: BossPhase = 1;
    private pause = 0;
    private pattern: BossPattern | null = null;
    private patternTime = 0;
    private nextAction = 0;
    private lastAttack: BossAttackKind | null = null;
    private forcedAttack: BossAttackKind | null = null;
    /** The attack in progress was asked for by `forceNextAttack`. */
    private isAttackForced = false;
    private jump: Jump | null = null;
    private drops: Drop[] = [];
    private volleyCount = 0;
    private fightDuration = 0;

    constructor(
        private readonly bossBody: BossBody,
        projectiles: ProjectileSystem,
        private readonly arena: Arena,
        private readonly listener: BossListener,
        private readonly random: RandomSource,
    ) {
        super(bossBody, () => stats, projectiles, { faction: 'enemy', hitRadius: bossConfig.hitRadius, projectileStyle: 'kingBlob' });
    }

    get phase() {
        return this.currentPhase;
    }

    get isAirborne() {
        return this.jump !== null;
    }

    /** Milliseconds since it woke up. */
    get fightTime() {
        return this.fightDuration;
    }

    get isEnraged() {
        return this.fightDuration >= bossConfig.rage.delay;
    }

    /** Asleep or in the air, nothing touches it. */
    get isTargetable() {
        return this.canBeHit;
    }

    protected override get canBeHit() {
        return super.canBeHit && this.motion !== 'asleep' && !this.jump;
    }

    wake() {
        if (this.motion === 'asleep') {
            this.motion = 'waking';
            this.motionTime = bossConfig.wakeDuration;
        }
    }

    get isPoisoned() {
        return this.status.isPoisoned;
    }

    applyStatus(charges: Partial<StatusCharges>) {
        if (this.canBeHit) {
            this.status.apply(charges);
        }
    }

    override checkDamageCollisions(projectile: Projectile): boolean {
        const hasHit = super.checkDamageCollisions(projectile);
        if (hasHit && projectile.effects) {
            this.applyStatus(projectile.effects);
        }
        return hasHit;
    }

    update(target: BossTarget, deltaTime: number) {
        if (this.isDead || this.isDisposed) {
            return;
        }
        const elapsed = Math.min(deltaTime, enemyConfig.maxFrameTime);
        if (this.motion !== 'asleep') {
            this.fightDuration += elapsed;
            const statusDamage = this.status.update(elapsed);
            if (statusDamage > 0) {
                this.takeDamage(statusDamage, true);
                if (this.isDead) {
                    return;
                }
            }
            // The cold slows everything it does.
            this.act(target, elapsed * this.status.speedMultiplier);
            this.touch(target);
        }
        this.bossBody.present(this.getPresentation());
    }

    private act(target: BossTarget, elapsed: number) {
        this.updateDrops(target, elapsed);
        if (this.motion !== 'awake') {
            this.motionTime -= elapsed;
            if (this.motionTime > 0) {
                return;
            }
            this.motion = 'awake';
        }
        // A jump always ends first.
        const phase = this.getPhaseForHealth();
        if (phase !== this.currentPhase && !this.jump) {
            this.changePhase(phase);
            return;
        }
        if (target.isDead && !this.jump) {
            this.endAttack();
            this.drops = [];
            return;
        }
        this.turnToward(target, elapsed);
        this.updateJump(target, elapsed);
        if (this.pattern) {
            this.updatePattern(this.pattern, target, elapsed);
            return;
        }
        this.pause -= elapsed;
        if (this.pause <= 0) {
            this.startAttack(target);
        }
    }

    private getPhaseForHealth(): BossPhase {
        const ratio = this.health / this.maxHealth;
        const [second, third] = bossConfig.phaseThresholds;
        if (ratio > second) {
            return 1;
        }
        return ratio > third ? 2 : 3;
    }

    private changePhase(phase: BossPhase) {
        this.currentPhase = phase;
        this.motion = 'changing';
        this.motionTime = bossConfig.phaseChangeDuration;
        if (this.isAttackForced && this.pattern) {
            // Cut short, it has not really been seen: it comes back after the change, unless another one is waiting.
            this.forcedAttack ??= this.pattern.kind;
        }
        this.endAttack();
        this.pause = 0;
        this.drops = [];
        this.listener.clearProjectiles();
    }

    private startAttack(target: BossTarget) {
        const kind = this.forcedAttack ?? pickBossAttack(this.currentPhase, this.lastAttack, this.listener.canSummon(), this.random);
        this.isAttackForced = this.forcedAttack !== null;
        this.forcedAttack = null;
        this.lastAttack = kind;
        this.pattern = createBossPattern(kind, this.currentPhase, this.random);
        this.patternTime = 0;
        this.nextAction = 0;
        this.updatePattern(this.pattern, target, 0);
    }

    private endAttack() {
        this.pattern = null;
        this.pause = bossConfig.pauses[this.currentPhase] * (this.isEnraged ? bossConfig.rage.pauseRatio : 1);
    }

    private updatePattern(pattern: BossPattern, target: BossTarget, elapsed: number) {
        this.patternTime += elapsed;
        for (; this.nextAction < pattern.actions.length && pattern.actions[this.nextAction].time <= this.patternTime; this.nextAction++) {
            this.carryOut(pattern.actions[this.nextAction].action, target);
        }
        if (this.patternTime >= pattern.duration && !this.jump) {
            this.endAttack();
        }
    }

    private carryOut(action: BossAction, target: BossTarget) {
        switch (action.type) {
            case 'volley': {
                const aim = action.isAimed ? this.getDirectionTo(target.position) : 0;
                this.fireVolley(action.angles.map(angle => aim + angle), action.speed);
                break;
            }
            case 'jump': {
                const to = this.arena.clamp({ x: target.position.x, y: target.position.z }, this.hitRadius + bossConfig.arena.landingMargin);
                this.jump = { from: { x: this.position.x, y: this.position.z }, to, elapsed: 0 };
                this.bossBody.setAirborne(true);
                break;
            }
            case 'summon':
                this.listener.summon();
                break;
            case 'drop':
                this.addDrop(target, action.isCentered);
                break;
        }
    }

    private fireVolley(directions: readonly number[], speed: number) {
        const { radius, rangeBeyondWall } = bossConfig.projectile;
        const position = { x: this.position.x, y: this.position.z };
        this.volleyCount++;
        for (const direction of directions) {
            // Projectiles leave from the edge of the body.
            const range = Math.max(0, this.arena.distanceToWall(position, direction) - this.hitRadius) + rangeBeyondWall;
            this.launchProjectile(direction, { speed, radius, range, ignoresObstacles: true });
        }
    }

    private updateJump(target: BossTarget, elapsed: number) {
        const { jump } = this;
        if (!jump) {
            return;
        }
        jump.elapsed += elapsed;
        const progress = Math.min(1, jump.elapsed / attacks.slam.announcement);
        this.bossBody.setPosition({
            x: jump.from.x + (jump.to.x - jump.from.x) * progress,
            y: this.position.y,
            z: jump.from.y + (jump.to.y - jump.from.y) * progress,
        });
        if (progress < 1) {
            return;
        }
        this.jump = null;
        this.bossBody.setAirborne(false);
        this.bossBody.showSplash(this.position, this.hitRadius);
        this.listener.onLanded();
        const { projectiles, speed } = attacks.slam;
        this.fireVolley(getRingAngles(projectiles), speed);
        if (this.isTouching(target)) {
            // Otherwise the player would be stuck under it.
            target.passThroughEnemies();
        }
    }

    private addDrop(target: BossTarget, isCentered: boolean) {
        const { spread, radius } = attacks.rain;
        const angle = this.random() * 2 * Math.PI;
        // The square root spreads the circles evenly.
        const distance = isCentered ? 0 : spread * Math.sqrt(this.random());
        const { x, y } = this.arena.clamp({
            x: target.position.x + Math.sin(angle) * distance,
            y: target.position.z + Math.cos(angle) * distance,
        }, radius);
        this.drops.push({ position: { x, y: 0, z: y }, age: 0 });
    }

    private updateDrops(target: BossTarget, elapsed: number) {
        const { fallDelay, radius, damage } = attacks.rain;
        for (const drop of this.drops) {
            drop.age += elapsed;
            if (drop.age >= fallDelay) {
                this.bossBody.showSplash(drop.position, radius);
                if (!target.isDead && this.getGroundDistance(drop.position, target.position) <= radius) {
                    target.takeDamage(damage);
                }
            }
        }
        this.drops = this.drops.filter(({ age }) => age < fallDelay);
    }

    /** Its body hurts, unless it is in the air. */
    private touch(target: BossTarget) {
        if (this.isTouching(target)) {
            target.takeDamage(bossConfig.contactDamage);
        }
    }

    private isTouching(target: BossTarget) {
        return !target.isDead && !this.jump
            && this.getGroundDistance(this.position, target.position) <= this.hitRadius + playerConfig.hitRadius + bossConfig.contactTolerance;
    }

    private turnToward(target: BossTarget, elapsed: number) {
        const maxRotation = bossConfig.turnSpeed * elapsed / 1000;
        const difference = MathUtils.angleDifference(this.rotation, this.getDirectionTo(target.position));
        this.rotation += Math.max(-maxRotation, Math.min(maxRotation, difference));
    }

    private getDirectionTo({ x, z }: Position) {
        return Math.atan2(x - this.position.x, z - this.position.z);
    }

    private getGroundDistance(first: Position, second: Position) {
        return distance2D({ x: first.x, y: first.z }, { x: second.x, y: second.z });
    }

    private getPresentation(): BossPresentation {
        const duration = this.motion === 'waking' ? bossConfig.wakeDuration : bossConfig.phaseChangeDuration;
        const isTimed = this.motion === 'waking' || this.motion === 'changing';
        return {
            motion: this.motion,
            motionProgress: isTimed ? Math.min(1, 1 - this.motionTime / duration) : 0,
            phase: this.currentPhase,
            attack: this.getAttack(),
            volleyCount: this.volleyCount,
            marks: this.getMarks(),
            status: this.status.mainKind,
        };
    }

    private getAttack(): BossAttackPresentation | null {
        if (!this.pattern) {
            return null;
        }
        const { kind, announcement, duration } = this.pattern;
        // Each jump of a slam has its own announcement.
        const length = kind === 'slam' ? announcement + attacks.slam.recovery : duration;
        const time = kind === 'slam' ? this.patternTime % length : this.patternTime;
        const isAnnounced = kind === 'slam' ? this.isAirborne : time < announcement;
        return {
            kind,
            step: isAnnounced ? 'announce' : 'execute',
            progress: Math.max(0, Math.min(1, isAnnounced ? time / announcement : (time - announcement) / (length - announcement))),
        };
    }

    private getMarks(): BossGroundMark[] {
        const { fallDelay, radius } = attacks.rain;
        const marks: BossGroundMark[] = this.drops.map(({ position, age }) => ({ position, radius, progress: age / fallDelay, hasDrop: true }));
        if (this.jump) {
            const { to, elapsed } = this.jump;
            marks.push({
                position: { x: to.x, y: 0, z: to.y },
                radius: this.hitRadius,
                progress: Math.min(1, elapsed / attacks.slam.announcement),
                hasDrop: false,
            });
        }
        return marks;
    }

    /** Debug: the next attack, whatever the phase, the previous one and the one in progress. */
    forceNextAttack(kind: BossAttackKind) {
        this.forcedAttack = kind;
    }

    /** Debug: makes the fight older, for the rage. */
    advanceFight(duration: number) {
        this.fightDuration += duration;
    }

    /** Debug: at least 1 point is left. */
    setHealth(health: number) {
        const next = Math.max(1, Math.min(this.maxHealth, health));
        if (next > this.health) {
            this.heal(next - this.health);
        }
        else {
            super.takeDamage(this.health - next);
        }
    }

    override takeDamage(damage: number, isOverTime = false) {
        // Burn and poison go on in the air.
        if (isOverTime || this.canBeHit) {
            super.takeDamage(damage, isOverTime);
        }
    }

    getDebugAttack(): DebugBossAttack | null {
        const attack = this.getAttack();
        return attack && { kind: attack.kind, step: attack.step };
    }

    getDebugEffects() {
        return this.status.getState();
    }
}
