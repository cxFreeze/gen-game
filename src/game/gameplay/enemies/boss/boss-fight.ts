import { distance2D, type Point2D } from '../../../math/geometry';
import { Random, type RandomSource } from '../../../math/random';
import type { GameView } from '../../game-view.interface';
import type { Player } from '../../player/player';
import type { ProjectileSystem } from '../../projectiles/projectile-system';
import type { DebugBoss, HudBoss } from '../../ui/ui-snapshot.interface';
import { Arena } from '../../world/arena';
import { getRegion, regionRules } from '../../world/regions';
import { worldConfig } from '../../world/world-config';
import type { EnemySystem } from '../enemy-system';
import { EnemyTypes } from '../enemy-types';
import { Boss } from './boss';
import { bossConfig } from './boss-config';
import type { ArenaWallBody, BossAttackKind } from './boss-presentation.interface';

const { lair } = worldConfig;
const servantChunk = 'servants';
/** Places tried around the boss for each servant. */
const servantTurns = 12;

/** The lair: its sleeping boss, the wall that closes it during the fight, and the servants. */
export class BossFight {
    private readonly arena = new Arena(lair, bossConfig.arena.wallRadius);
    private state: DebugBoss['state'] = 'asleep';
    /** Null while its chunk is not loaded, unless it fights. */
    private boss: Boss | null = null;
    private wall: ArenaWallBody | null = null;
    private servantSlot = 0;

    constructor(
        private readonly view: GameView,
        private readonly player: Player,
        private readonly enemies: EnemySystem,
        private readonly projectiles: ProjectileSystem,
        private readonly onDefeated: () => void,
        /** The boss hits the ground at the end of a jump. */
        private readonly onLanded: () => void,
        private readonly random: RandomSource = Random.createSource('boss'),
    ) {}

    get isDefeated() {
        return this.state === 'dead';
    }

    /** Shows the sleeping boss with its lair. */
    onChunkLoaded(chunk: string) {
        if (chunk === `${lair.x}/${lair.y}`) {
            this.createBoss();
        }
    }

    onChunkUnloaded(chunk: string) {
        if (chunk === `${lair.x}/${lair.y}` && this.state === 'asleep') {
            this.removeBoss();
        }
    }

    update(deltaTime: number) {
        const { boss, player } = this;
        if (!boss || this.state === 'dead') {
            return;
        }
        if (this.state === 'asleep' && !player.isDead
            && distance2D({ x: player.position.x, y: player.position.z }, lair) < bossConfig.arena.triggerDistance) {
            this.start();
        }
        boss.update(player, deltaTime);
        if (boss.isDead) {
            this.end();
        }
    }

    start() {
        if (this.state !== 'asleep') {
            return;
        }
        this.state = 'fighting';
        this.createBoss().wake();
        this.player.arena = this.arena;
        this.enemies.arena = this.arena;
        this.wall = this.view.createArenaWall({ x: lair.x, y: 0, z: lair.y }, this.arena.radius);
    }

    private end() {
        this.state = 'dead';
        this.player.arena = null;
        this.enemies.arena = null;
        this.enemies.boss = null;
        this.wall?.lower();
        this.wall = null;
        this.projectiles.clear();
        this.enemies.killServants();
        this.onDefeated();
    }

    private createBoss(): Boss {
        if (!this.boss) {
            const body = this.view.createBoss(bossConfig.hitRadius, { x: lair.x, y: 0, z: lair.y });
            // Faces the entrance.
            body.rotation = Math.PI / 2;
            this.boss = new Boss(body, this.projectiles, this.arena, {
                clearProjectiles: () => this.projectiles.clear(),
                canSummon: () => this.enemies.servantCount < bossConfig.attacks.summon.maxAlive,
                summon: () => this.summon(),
                onLanded: this.onLanded,
            }, this.random);
            this.enemies.boss = this.boss;
        }
        return this.boss;
    }

    private removeBoss() {
        this.boss?.dispose();
        this.boss = null;
        this.enemies.boss = null;
    }

    /** Hoppers or blobs all around the boss, up to the maximum. */
    private summon() {
        const { count, maxAlive } = bossConfig.attacks.summon;
        const total = Math.min(count, maxAlive - this.enemies.servantCount);
        const firstTurn = this.random();
        for (let index = 0; index < total; index++) {
            this.spawnServant(firstTurn + index / total);
        }
    }

    private spawnServant(firstTurn: number) {
        const { boss } = this;
        if (!boss) {
            return;
        }
        const type = this.random() < 0.5 ? 'hopper' : 'blob';
        const { hitRadius } = EnemyTypes[type];
        const distance = bossConfig.hitRadius + bossConfig.attacks.summon.distance + hitRadius;
        const { healthMultiplier, projectileSpeedMultiplier } = regionRules[getRegion(lair.x)];
        const slot = `${this.servantSlot++}`;
        for (let turn = 0; turn < servantTurns; turn++) {
            const angle = (firstTurn + turn / servantTurns) * 2 * Math.PI;
            const spot: Point2D = { x: boss.position.x + Math.sin(angle) * distance, y: boss.position.z + Math.cos(angle) * distance };
            if (this.arena.contains(spot, hitRadius) && this.enemies.spawnEnemy({
                type,
                position: { x: spot.x, y: 0, z: spot.y },
                chunk: servantChunk,
                slot,
                isServant: true,
                healthMultiplier,
                projectileSpeedMultiplier,
            })) {
                return;
            }
        }
    }

    getHud(): HudBoss | null {
        return this.state === 'fighting' && this.boss
            ? { id: 'king-blob', healthRatio: this.boss.health / this.boss.maxHealth, phaseThresholds: bossConfig.phaseThresholds } : null;
    }

    setHealth(health: number) {
        if (Number.isFinite(health) && this.state !== 'dead') {
            this.createBoss().setHealth(health);
        }
    }

    forceNextAttack(attack: BossAttackKind) {
        if (this.state !== 'dead') {
            this.createBoss().forceNextAttack(attack);
        }
    }

    advance(duration: number) {
        if (this.state === 'fighting' && Number.isFinite(duration) && duration > 0) {
            this.boss?.advanceFight(duration);
        }
    }

    kill() {
        if (this.state !== 'dead') {
            this.createBoss().die();
            this.end();
        }
    }

    getDebugState(): DebugBoss {
        const { boss, state } = this;
        const effects = boss?.getDebugEffects() ?? { burn: 0, poison: 0, isChilled: false, isFrozen: false };
        return {
            state,
            phase: boss?.phase ?? 1,
            health: state === 'dead' ? 0 : boss?.health ?? bossConfig.health,
            maxHealth: boss?.maxHealth ?? bossConfig.health,
            attack: state === 'dead' ? null : boss?.getDebugAttack() ?? null,
            isEnraged: boss?.isEnraged ?? false,
            isAirborne: boss?.isAirborne ?? false,
            fightTime: Math.round(boss?.fightTime ?? 0),
            servantCount: this.enemies.servantCount,
            x: boss?.position.x ?? lair.x,
            y: boss?.position.z ?? lair.y,
            effects,
        };
    }

    dispose() {
        this.wall?.dispose();
        this.wall = null;
        this.removeBoss();
    }
}
