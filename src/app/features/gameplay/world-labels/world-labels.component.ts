import { afterNextRender, Component, DestroyRef, ElementRef, inject, viewChildren } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GameRuntimeService, type WorldAnchor } from '../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { npcRoles, type NpcId } from '../npc-display';

/** The name and the role of each NPC on screen, above its head. */
@Component({
    selector: 'gg-world-labels',
    template: `
        @for (npc of npcs; track npc) {
            <div #label class="label" [attr.data-npc]="npc">
                <div class="name">{{ i18n.t(\`npc.\${npc}.name\`) }}</div>
                <div class="role">{{ i18n.t(npcRoles[npc]) }}</div>
            </div>
        }
    `,
    styleUrl: './world-labels.component.scss',
})
export class WorldLabelsComponent {
    protected readonly i18n = inject(TranslationService);
    protected readonly npcRoles = npcRoles;
    protected readonly npcs: readonly NpcId[] = ['barnaby', 'ozric', 'berta', 'fred', 'pip', 'rusty'];
    private readonly labels = viewChildren<ElementRef<HTMLElement>>('label');

    constructor() {
        const { worldAnchors$ } = inject(GameRuntimeService);
        const destroyRef = inject(DestroyRef);
        // The labels move on every frame: change detection is left out of it.
        afterNextRender(() => worldAnchors$.pipe(takeUntilDestroyed(destroyRef)).subscribe(anchors => this.moveLabels(anchors)));
    }

    private moveLabels(anchors: readonly WorldAnchor[]) {
        for (const { nativeElement: { style, dataset } } of this.labels()) {
            const anchor = anchors.find(({ npc }) => npc === dataset['npc']);
            style.visibility = anchor ? 'visible' : 'hidden';
            if (anchor) {
                // In container units, so that nothing has to be measured.
                style.transform = `translate(${anchor.x * 100}cqw, ${anchor.y * 100}cqh) translate(-50%, -100%)`;
            }
        }
    }
}
