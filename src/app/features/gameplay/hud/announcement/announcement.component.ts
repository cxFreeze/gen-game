import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GameRuntimeService, type HudItem } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { IconComponent } from '../../../../shared/icon/icon.component';

const duration = 2500;

/** Shows the items obtained during the run, one after the other. A cleared place is not announced: its chest says it. */
@Component({
    selector: 'gg-announcement',
    imports: [IconComponent],
    host: { 'role': 'status' },
    template: `
        @if (current(); as item) {
            <gg-icon [name]="item" />
            <div class="title">{{ i18n.t(\`item.\${item}.name\`) }}</div>
            <div>{{ i18n.t(\`item.\${item}.effect\`) }}</div>
        }
    `,
    styleUrl: './announcement.component.scss',
})
export class AnnouncementComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly queue = signal<readonly HudItem['id'][]>([]);
    protected readonly current = computed(() => this.queue().at(0));
    private timeout: ReturnType<typeof setTimeout> | undefined;

    constructor() {
        inject(GameRuntimeService).gameEvent$.pipe(takeUntilDestroyed()).subscribe(event => {
            if (event.type === 'item-obtained') {
                this.queue.update(queue => [...queue, event.item]);
                this.timeout ??= this.scheduleNext();
            }
        });
        inject(DestroyRef).onDestroy(() => clearTimeout(this.timeout));
    }

    private scheduleNext(): ReturnType<typeof setTimeout> {
        return setTimeout(() => {
            this.queue.update(queue => queue.slice(1));
            this.timeout = this.queue().length > 0 ? this.scheduleNext() : undefined;
        }, duration);
    }
}
