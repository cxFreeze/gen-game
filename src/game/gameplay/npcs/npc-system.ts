import { distance2D, type Point2D } from '../../math/geometry';
import { MathUtils } from '../../math/math';
import { Random, type RandomSource } from '../../math/random';
import type { GameView } from '../game-view.interface';
import { turnToward } from '../player/fire-arc';
import type { PlayerProfile } from '../progression/player-profile.interface';
import type { DebugNpc } from '../ui/ui-snapshot.interface';
import { DialoguePicker, type Dialogue } from './dialogues';
import { npcConfig, npcDefinitions, type NpcDefinition } from './npc-definitions';
import type { NpcBody, NpcId, NpcService } from './npc.interface';

/** The lines of an NPC, then its service when it has one. */
export interface Conversation extends Dialogue {
    readonly npc: NpcId;
    readonly service: NpcService | null;
    /** The lines have been read, and the service is on screen. */
    readonly isServiceOpen: boolean;
}

/** What the NPCs need to know, and what they change. */
export interface NpcListener {
    getProfile(): PlayerProfile;
    hasArmoryOffer(): boolean;
    onIntroSeen(): void;
}

interface Npc {
    readonly definition: NpcDefinition;
    readonly body: NpcBody;
}

/** Angle under which an NPC counts as facing the player. */
const facingTolerance = 0.05;

function getDirection(from: Point2D, to: Point2D): number {
    return Math.atan2(to.x - from.x, to.y - from.y);
}

/** The villagers: who can be talked to, and the conversation under way. */
export class NpcSystem {
    private readonly npcs: readonly Npc[];
    private readonly dialogues: DialoguePicker;
    private prompted: NpcDefinition | null = null;
    private currentConversation: Conversation | null = null;
    /** Milliseconds before the introduction, or null when it is not expected. */
    private introDelay: number | null = null;

    constructor(view: GameView, private readonly listener: NpcListener, random: RandomSource = Random.createSource('dialogues')) {
        this.dialogues = new DialoguePicker(random);
        this.npcs = npcDefinitions.map(definition => {
            const { id, x, y, direction } = definition;
            const body = view.createNpc(id, { x, y: 0, z: y });
            body.rotation = direction;
            return { definition, body };
        });
    }

    /** The interaction key would start a conversation. */
    get canTalk() {
        return this.prompted !== null;
    }

    get conversation() {
        return this.currentConversation;
    }

    /** The mayor speaks first to a player who has never heard him. */
    scheduleIntro() {
        if (!this.listener.getProfile().hasSeenIntro) {
            this.introDelay = npcConfig.introDelay;
        }
    }

    /** `player` is null once dead. */
    update(player: Point2D | null, isInteracting: boolean, deltaTime: number) {
        this.turnNpcs(player, deltaTime);
        if (!player) {
            this.currentConversation = null;
            this.prompted = null;
            return;
        }
        this.updateIntro(deltaTime);
        this.prompted = this.currentConversation ? null : this.findClosest(player);
        if (this.prompted && isInteracting) {
            this.talk(this.prompted);
        }
    }

    private turnNpcs(player: Point2D | null, deltaTime: number) {
        for (const { definition, body } of this.npcs) {
            const isAttentive = player && (this.currentConversation?.npc === definition.id
                || distance2D(player, definition) <= npcConfig.interactionDistance);
            const target = isAttentive ? getDirection(definition, player) : definition.direction;
            body.rotation = turnToward(body.rotation, target, npcConfig.turnSpeed * deltaTime / 1000);
        }
    }

    private updateIntro(deltaTime: number) {
        if (this.introDelay === null) {
            return;
        }
        this.introDelay -= deltaTime;
        if (this.introDelay > 0 || this.currentConversation) {
            return;
        }
        this.introDelay = null;
        // The player may already have talked to the mayor.
        if (!this.listener.getProfile().hasSeenIntro) {
            this.start('barnaby', { dialogue: 'barnaby.intro', followUp: null }, null);
        }
    }

    private findClosest(player: Point2D): NpcDefinition | null {
        const [closest] = this.npcs.map(({ definition }) => definition)
            .filter(definition => distance2D(player, definition) <= npcConfig.interactionDistance)
            .sort((first, second) => distance2D(player, first) - distance2D(player, second));
        return closest ?? null;
    }

    private talk({ id, service }: NpcDefinition) {
        const hasOffer = this.listener.hasArmoryOffer();
        this.start(id, this.dialogues.pick(id, this.listener.getProfile(), hasOffer), service === 'armory' && !hasOffer ? null : service);
    }

    private start(npc: NpcId, dialogue: Dialogue, service: NpcService | null) {
        this.prompted = null;
        this.currentConversation = { npc, ...dialogue, service, isServiceOpen: false };
    }

    /** The lines have been read: opens the service of the NPC, or ends the conversation. */
    continue() {
        const conversation = this.currentConversation;
        if (conversation?.service && !conversation.isServiceOpen) {
            this.currentConversation = { ...conversation, isServiceOpen: true };
        }
        else {
            this.end();
        }
    }

    end() {
        const hasHeardIntro = this.currentConversation?.dialogue === 'barnaby.intro';
        this.currentConversation = null;
        if (hasHeardIntro) {
            this.listener.onIntroSeen();
        }
    }

    /** The armorer has nothing left to sell: she says so when her offer was on screen. */
    onArmorySold() {
        if (this.currentConversation?.service === 'armory') {
            this.start('berta', { dialogue: 'berta.sold', followUp: null }, null);
        }
    }

    /** A spot in front of an NPC, within reach. */
    getSpotInFrontOf(id: NpcId): Point2D | null {
        const definition = npcDefinitions.find(candidate => candidate.id === id);
        const distance = npcConfig.interactionDistance / 2 + npcConfig.radius / 2;
        return definition ? {
            x: definition.x + Math.sin(definition.direction) * distance,
            y: definition.y + Math.cos(definition.direction) * distance,
        } : null;
    }

    getDebugNpcs(player: Point2D): DebugNpc[] {
        return this.npcs.map(({ definition, body }) => ({
            id: definition.id,
            x: definition.x,
            y: definition.y,
            distance: distance2D(player, definition),
            isFacingPlayer: Math.abs(MathUtils.angleDifference(body.rotation, getDirection(definition, player))) <= facingTolerance,
        }));
    }

    dispose() {
        this.npcs.forEach(({ body }) => body.dispose());
    }
}
