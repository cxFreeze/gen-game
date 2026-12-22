import { Component, computed, effect, inject, input, linkedSignal } from '@angular/core';
import { GameRuntimeService, type DialogueInteraction } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { PanelComponent } from '../../../../shared/panel/panel.component';
import { npcRoles } from '../../npc-display';
import { getDialoguePages } from '../dialogue-pages';

/** Milliseconds per letter. */
const letterInterval = 25;
const advanceKeys = ['KeyE', 'Space', 'Enter', 'NumpadEnter'];

/** What an NPC says, page by page. The first key press shows the whole page, the next one turns it. */
@Component({
    selector: 'gg-dialogue-box',
    imports: [PanelComponent],
    host: {
        'role': 'region',
        '[attr.aria-label]': 'i18n.t("dialogue.label")',
        '(click)': 'advance()',
        '(window:keydown)': 'onKeydown($event)',
    },
    template: `
        <gg-panel>
            <header>
                <span class="name">{{ i18n.t(\`npc.\${interaction().npc}.name\`) }}</span>
                <span class="role">{{ i18n.t(npcRoles[interaction().npc]) }}</span>
            </header>
            <!-- The rest of the page is there but hidden, so that words never jump to the next line. -->
            <p aria-hidden="true">{{ text().slice(0, shownLength()) }}<span class="pending">{{ text().slice(shownLength()) }}</span></p>
            <div class="full-text" aria-live="polite">{{ text() }}</div>
            <div class="next" [class.is-shown]="isPageShown() && hasNextPage()"></div>
        </gg-panel>
    `,
    styleUrl: './dialogue-box.component.scss',
})
export class DialogueBoxComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly gameRuntime = inject(GameRuntimeService);
    readonly interaction = input.required<DialogueInteraction>();
    protected readonly npcRoles = npcRoles;
    private readonly pages = computed(() => getDialoguePages(this.interaction()));
    private readonly page = linkedSignal({ source: this.pages, computation: () => 0 });
    protected readonly text = computed(() => this.i18n.t(this.pages()[this.page()], this.interaction().params));
    protected readonly shownLength = linkedSignal({ source: this.text, computation: () => 0 });
    protected readonly isPageShown = computed(() => this.shownLength() >= this.text().length);
    protected readonly hasNextPage = computed(() => this.page() < this.pages().length - 1);

    constructor() {
        effect(onCleanup => {
            const { length } = this.text();
            const interval = setInterval(() => {
                this.shownLength.update(shown => Math.min(length, shown + 1));
                if (this.isPageShown()) {
                    clearInterval(interval);
                }
            }, letterInterval);
            onCleanup(() => clearInterval(interval));
        });
    }

    protected onKeydown(event: KeyboardEvent) {
        if (event.defaultPrevented || !advanceKeys.includes(event.code)) {
            return;
        }
        event.preventDefault();
        // The key that opened the dialogue may still be held.
        if (!event.repeat) {
            this.advance();
        }
    }

    protected advance() {
        if (!this.isPageShown()) {
            this.shownLength.set(this.text().length);
        }
        else if (this.hasNextPage()) {
            this.page.update(page => page + 1);
        }
        else {
            this.gameRuntime.send({ type: 'continueInteraction' });
        }
    }
}
