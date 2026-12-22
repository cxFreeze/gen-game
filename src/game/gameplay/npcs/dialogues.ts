import type { RandomSource } from '../../math/random';
import type { PlayerProfile } from '../progression/player-profile.interface';
import type { NpcId } from './npc.interface';

const barnabyLines = ['barnaby.east', 'barnaby.day', 'barnaby.camps'] as const;
const ozricLines = ['ozric.crystals', 'ozric.steady'] as const;
const fredTheories = [
    'fred.moon', 'fred.quantum', 'fred.blackHoles', 'fred.stars', 'fred.gravity',
    'fred.universe', 'fred.parallel', 'fred.retrograde', 'fred.time', 'fred.light',
] as const;
const pipLines = ['pip.spiker', 'pip.hopper', 'pip.lancer', 'pip.brute', 'pip.elite'] as const;
const rustyLines = ['rusty.aim', 'rusty.hamlets', 'rusty.chests', 'rusty.shield', 'rusty.roads'] as const;

/** Identifiers only: the interface owns the texts and their pages. */
export type DialogueId =
    | 'barnaby.intro' | 'barnaby.victory' | typeof barnabyLines[number]
    | typeof ozricLines[number]
    | 'berta.offer' | 'berta.sold'
    | typeof fredTheories[number] | 'fred.lard'
    | typeof pipLines[number]
    | typeof rustyLines[number];

export interface Dialogue {
    readonly dialogue: DialogueId;
    /** Said right after, or null. */
    readonly followUp: DialogueId | null;
}

/** Barnaby tells his introduction again once every so many conversations. */
const introInterval = 3;
const lardChance = 0.5;

/** Chooses what each NPC says. Its memory lasts for the run. */
export class DialoguePicker {
    private readonly lastLines = new Map<NpcId, DialogueId>();
    private barnabyCount = 0;
    private hasMetFred = false;

    constructor(private readonly random: RandomSource) {}

    pick(npc: NpcId, profile: PlayerProfile, hasArmoryOffer: boolean): Dialogue {
        switch (npc) {
            case 'barnaby':
                return this.pickBarnaby(profile);
            case 'ozric':
                return this.pickLine(npc, ozricLines);
            case 'berta':
                return { dialogue: hasArmoryOffer ? 'berta.offer' : 'berta.sold', followUp: null };
            case 'fred':
                return this.pickFred();
            case 'pip':
                return this.pickLine(npc, pipLines);
            case 'rusty':
                return this.pickLine(npc, rustyLines);
        }
    }

    private pickBarnaby({ hasSeenIntro, victories, day }: PlayerProfile): Dialogue {
        if (!hasSeenIntro || ++this.barnabyCount % introInterval === 0) {
            return { dialogue: 'barnaby.intro', followUp: null };
        }
        if (victories > 0) {
            return { dialogue: 'barnaby.victory', followUp: null };
        }
        // On the first day, the bell has not rung yet.
        return this.pickLine('barnaby', day > 1 ? barnabyLines : barnabyLines.filter(line => line !== 'barnaby.day'));
    }

    private pickFred(): Dialogue {
        const theory = this.pickLine('fred', fredTheories);
        const isLardTime = !this.hasMetFred || this.random() < lardChance;
        this.hasMetFred = true;
        return isLardTime ? { ...theory, followUp: 'fred.lard' } : theory;
    }

    /** Never the same line twice in a row. */
    private pickLine(npc: NpcId, lines: readonly DialogueId[]): Dialogue {
        const candidates = lines.filter(line => line !== this.lastLines.get(npc));
        const dialogue = candidates[Math.floor(this.random() * candidates.length)];
        this.lastLines.set(npc, dialogue);
        return { dialogue, followUp: null };
    }
}
