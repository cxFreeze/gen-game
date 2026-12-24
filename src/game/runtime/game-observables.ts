import { BehaviorSubject, Subject } from 'rxjs';
import type { GameEvent, HudSnapshot, PlayerProfile, RunSnapshot, UiInteraction, UiSnapshot } from '../gameplay/game';
import type { WorldAnchor } from '../rendering/ui/world-anchor.interface';
import type { GameStats } from './game-stats.interface';
import { hasSameData } from './has-same-data';

const emptyDebugStats: Readonly<GameStats> = {
    fps: 0,
    frameTime: 0,
    worldX: 0,
    worldY: 0,
    meshCount: 0,
    polygonCount: 0,
};
const emptyHud: HudSnapshot = {
    health: 0,
    maxHealth: 0,
    shield: 0,
    rollCharge: 1,
    crystals: 0,
    items: [],
    stats: { damage: 0, fireRate: 0, speed: 0, range: 0, criticalChance: 0, shieldCapacity: 0 },
    boss: null,
    prompt: null,
};
const initialRunState: RunSnapshot = { status: 'playing', summary: null };

const debugStats = new BehaviorSubject<Readonly<GameStats>>(emptyDebugStats);
const hud = new BehaviorSubject<HudSnapshot>(emptyHud);
const runState = new BehaviorSubject<RunSnapshot>(initialRunState);
const interaction = new BehaviorSubject<UiInteraction | null>(null);
const profile = new BehaviorSubject<PlayerProfile | null>(null);
const worldAnchors = new BehaviorSubject<readonly WorldAnchor[]>([]);
const gameEvent = new Subject<GameEvent>();

export const debugStats$ = debugStats.asObservable();
export const hud$ = hud.asObservable();
export const runState$ = runState.asObservable();
/** The panel to open, or null when there is none. */
export const interaction$ = interaction.asObservable();
/** The profile to save, or null when no session is running. */
export const profile$ = profile.asObservable();
/** Labels on screen, up to once per frame. */
export const worldAnchors$ = worldAnchors.asObservable();
export const gameEvent$ = gameEvent.asObservable();

function publishChange<T>(subject: BehaviorSubject<T>, value: T) {
    if (!hasSameData(subject.value, value)) {
        subject.next(value);
    }
}

/** Called on every frame: each stream emits only when its own data has changed. */
export function publishUiSnapshot(snapshot: UiSnapshot) {
    publishChange(hud, snapshot.hud);
    publishChange(runState, snapshot.runState);
    publishChange(interaction, snapshot.interaction);
    publishChange(profile, snapshot.profile);
}

export function publishWorldAnchors(anchors: readonly WorldAnchor[]) {
    publishChange(worldAnchors, anchors);
}

export function resetUiSnapshot() {
    publishWorldAnchors([]);
    publishChange(hud, emptyHud);
    publishChange(runState, initialRunState);
    publishChange(interaction, null);
    publishChange(profile, null);
}

export function publishGameEvent(event: GameEvent) {
    gameEvent.next(event);
}

export function publishDebugStats(stats: Readonly<GameStats>) {
    debugStats.next({ ...stats });
}

export function resetDebugStats() {
    debugStats.next(emptyDebugStats);
}
