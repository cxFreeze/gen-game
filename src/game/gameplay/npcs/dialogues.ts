import type { RandomSource } from '../../math/random';
import type { PlayerProfile } from '../progression/player-profile.interface';
import type { NpcId } from './npc.interface';

const barnabyLines = ['barnaby.east', 'barnaby.day', 'barnaby.worry'] as const;
const ozricLines = ['ozric.crystals', 'ozric.steady'] as const;
const fredLines = [
    'fred.moon', 'fred.quantum', 'fred.blackHoles', 'fred.stars', 'fred.gravity', 'fred.lard',
    'fred.universe', 'fred.parallel', 'fred.retrograde', 'fred.time', 'fred.light',
] as const;
const pipLines = ['pip.brother', 'pip.night', 'pip.road', 'pip.walls', 'pip.count', 'pip.spared'] as const;
const rustyLines = ['rusty.spared', 'rusty.attack', 'rusty.watch', 'rusty.family', 'rusty.last'] as const;

/** Identifiers only: the interface owns the texts and their pages. */
export type DialogueId =
    | 'barnaby.intro' | 'barnaby.victory' | typeof barnabyLines[number]
    | typeof ozricLines[number]
    | 'berta.offer' | 'berta.fitted'
    | typeof fredLines[number]
    | typeof pipLines[number]
    | typeof rustyLines[number];

/** Barnaby tells his introduction again once every so many conversations. */
const introInterval = 3;

/** Chooses what each NPC says. Its memory lasts for the run. */
export class DialoguePicker {
    private readonly lastLines = new Map<NpcId, DialogueId>();
    private barnabyCount = 0;

    constructor(private readonly random: RandomSource) {}

    pick(npc: NpcId, profile: PlayerProfile, hasArmoryOffer: boolean): DialogueId {
        switch (npc) {
            case 'barnaby':
                return this.pickBarnaby(profile);
            case 'ozric':
                return this.pickLine(npc, ozricLines);
            case 'berta':
                return hasArmoryOffer ? 'berta.offer' : 'berta.fitted';
            case 'fred':
                return this.pickLine(npc, fredLines);
            case 'pip':
                return this.pickLine(npc, pipLines);
            case 'rusty':
                return this.pickLine(npc, rustyLines);
        }
    }

    private pickBarnaby({ hasSeenIntro, victories, day }: PlayerProfile): DialogueId {
        if (!hasSeenIntro || ++this.barnabyCount % introInterval === 0) {
            return 'barnaby.intro';
        }
        if (victories > 0) {
            return 'barnaby.victory';
        }
        // On the first day, the bell has not rung yet.
        return this.pickLine('barnaby', day > 1 ? barnabyLines : barnabyLines.filter(line => line !== 'barnaby.day'));
    }

    /** Never the same line twice in a row. */
    private pickLine(npc: NpcId, lines: readonly DialogueId[]): DialogueId {
        const candidates = lines.filter(line => line !== this.lastLines.get(npc));
        const dialogue = candidates[Math.floor(this.random() * candidates.length)];
        this.lastLines.set(npc, dialogue);
        return dialogue;
    }
}
