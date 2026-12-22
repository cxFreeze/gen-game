import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GameRuntimeService, type GameEvent, type HudItem } from '../../../../core/game-runtime/game-runtime.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { IconComponent } from '../../../../shared/icon/icon.component';

type Announcement =
    | { readonly kind: 'place', readonly place: 'camp' | 'hamlet' | 'town' }
    | { readonly kind: 'item', readonly item: HudItem['id'] };

const duration = 2500;

function getAnnouncement(event: GameEvent): Announcement | null {
    switch (event.type) {
        case 'item-obtained':
            return { kind: 'item', item: event.item };
        case 'place-cleared': {
            const { place } = event;
            return place === 'camp' || place === 'hamlet' || place === 'town' ? { kind: 'place', place } : null;
        }
        default:
            return null;
    }
}

/** Shows the events of the run, one after the other. */
@Component({
    selector: 'gg-announcement',
    imports: [IconComponent],
    host: { 'role': 'status' },
    template: `
        @if (current(); as announcement) {
            @if (announcement.kind === 'place') {
                <div class="title">{{ i18n.t(\`hud.placeCleared.\${announcement.place}\`) }}</div>
            }
            @else {
                <gg-icon [name]="announcement.item" />
                <div class="title">{{ i18n.t(\`item.\${announcement.item}.name\`) }}</div>
                <div>{{ i18n.t(\`item.\${announcement.item}.effect\`) }}</div>
            }
        }
    `,
    styleUrl: './announcement.component.scss',
})
export class AnnouncementComponent {
    protected readonly i18n = inject(TranslationService);
    private readonly queue = signal<readonly Announcement[]>([]);
    protected readonly current = computed(() => this.queue().at(0));
    private timeout: ReturnType<typeof setTimeout> | undefined;

    constructor() {
        inject(GameRuntimeService).gameEvent$.pipe(takeUntilDestroyed()).subscribe(event => {
            const announcement = getAnnouncement(event);
            if (announcement) {
                this.queue.update(queue => [...queue, announcement]);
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
