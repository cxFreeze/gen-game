import { computed, inject, Service, signal } from '@angular/core';
import { GameRuntimeService, type HudItem, type WorldAnchor } from '../../core/game-runtime/game-runtime.service';

/** The enemies that can be spawned, in the order of the buttons. */
const enemyTypes = ['blob', 'hopper', 'spitter', 'spiker', 'lancer', 'brute'] as const;
type EnemyType = typeof enemyTypes[number];
/** The places to teleport to, in the order of the buttons. */
const placeTargets = ['camp', 'occupiedHamlet', 'peacefulHamlet', 'town', 'lair'] as const;
type PlaceTarget = typeof placeTargets[number];
/** The items that can be given, from the most common to the rarest. */
const itemIds = [
    'heavy-slugs', 'oiled-bolt', 'long-barrel', 'hollow-points', 'light-stock', 'lucky-clover',
    'twin-barrel', 'piercing-rounds', 'ember-rounds', 'venom-rounds', 'frost-rounds', 'ricochet', 'swivel-harness', 'vampire-beak',
    'explosive-tips', 'homing-feathers', 'aegis-core', 'overclock',
] satisfies ReadonlyArray<HudItem['id']>;
/** The villagers to teleport to. */
const npcIds = ['barnaby', 'ozric', 'berta', 'fred', 'pip', 'rusty'] satisfies ReadonlyArray<WorldAnchor['npc']>;
const crystalAmount = 100;
const spawnDistance = 150;
const killRadius = 400;

@Service()
export class DebugPanelService {
    private readonly gameRuntime = inject(GameRuntimeService);
    private readonly panelDisplayed = signal(false);
    private readonly fpsDisplayed = signal(true);

    private readonly spawnsElites = signal(false);

    readonly enemyTypes = enemyTypes;
    readonly placeTargets = placeTargets;
    readonly itemIds = itemIds;
    readonly npcIds = npcIds;
    readonly isSpawningElites = this.spawnsElites.asReadonly();
    readonly isVisible = this.panelDisplayed.asReadonly();
    readonly showFps = this.fpsDisplayed.asReadonly();
    readonly seed = this.gameRuntime.seed;
    readonly day = computed(() => this.gameRuntime.profile()?.day ?? 1);
    readonly worldX = computed(() => this.gameRuntime.stats().worldX);
    readonly worldY = computed(() => this.gameRuntime.stats().worldY);
    readonly meshCount = computed(() => this.gameRuntime.stats().meshCount);
    readonly polygonCount = computed(() => this.gameRuntime.stats().polygonCount);
    readonly fps = computed(() => this.gameRuntime.stats().fps);
    readonly frameTime = computed(() => this.gameRuntime.stats().frameTime);
    readonly isDuckVisible = computed(() => this.gameRuntime.controls().isDuckVisible);
    readonly areTreesVisible = computed(() => this.gameRuntime.controls().areTreesVisible);
    readonly isSkyView = computed(() => this.gameRuntime.controls().isSkyView);
    readonly isInvincible = computed(() => this.gameRuntime.controls().isInvincible);
    readonly worldPosition = computed(() => `${this.worldX().toFixed(0)} / ${this.worldY().toFixed(0)}`);

    togglePanel() {
        this.panelDisplayed.update(isVisible => !isVisible);
    }

    hideShadows() {
        this.gameRuntime.hideShadows();
    }

    toggleDuck() {
        this.gameRuntime.toggleDuck();
    }

    toggleTrees() {
        this.gameRuntime.toggleTrees();
    }

    toggleSkyView() {
        this.gameRuntime.toggleSkyView();
    }

    toggleInvincibility() {
        this.gameRuntime.send({ type: 'debugSetInvincible', isInvincible: !this.isInvincible() });
    }

    teleport(x: number, y: number) {
        this.gameRuntime.send({ type: 'debugTeleport', x, y });
    }

    teleportToPlace(place: PlaceTarget) {
        this.gameRuntime.send({ type: 'debugTeleportToPlace', place });
    }

    teleportToNpc(npc: typeof npcIds[number]) {
        this.gameRuntime.send({ type: 'debugTeleportToNpc', npc });
    }

    returnToVillage() {
        this.gameRuntime.send({ type: 'debugReturnToVillage' });
    }

    toggleElites() {
        this.spawnsElites.update(isSpawningElites => !isSpawningElites);
    }

    spawnEnemy(enemy: EnemyType) {
        this.gameRuntime.send({ type: 'debugSpawnEnemyNearPlayer', enemy, isElite: this.isSpawningElites(), distance: spawnDistance });
    }

    killEnemiesAround() {
        this.gameRuntime.send({ type: 'debugKillEnemies', radius: killRadius });
    }

    removeEnemies() {
        this.gameRuntime.send({ type: 'debugRemoveEnemies' });
    }

    addCrystals() {
        this.gameRuntime.send({ type: 'debugAddCrystals', amount: crystalAmount });
    }

    giveRandomItem() {
        this.gameRuntime.send({ type: 'debugGiveRandomItem' });
    }

    giveItem(id: string) {
        const item = itemIds.find(candidate => candidate === id);
        if (item) {
            this.gameRuntime.send({ type: 'debugGiveItem', item });
        }
    }

    killPlayer() {
        this.gameRuntime.send({ type: 'debugKillPlayer' });
    }

    winRun() {
        this.gameRuntime.send({ type: 'debugWinRun' });
    }

    goToNextDay() {
        this.gameRuntime.send({ type: 'debugSetDay', day: this.day() + 1 });
    }

    resetIntro() {
        this.gameRuntime.send({ type: 'debugResetIntro' });
    }

    clearSave() {
        this.gameRuntime.send({ type: 'debugClearSave' });
    }
}
