import { Component, ElementRef, inject, input } from '@angular/core';
import { getTooltipPosition } from './tooltip-position';

/** Counts the tooltips, for their identifiers. */
let tooltipCount = 0;

/** The box of a tooltip, opened by `TooltipDirective`. A popover: the browser draws it above everything, modal dialogs included. */
@Component({
    selector: 'gg-tooltip',
    host: {
        'role': 'tooltip',
        'popover': 'manual',
        '[id]': 'id',
    },
    template: `
        @if (heading(); as heading) {
            <!-- The element already bears this name: only the text describes it. -->
            <div class="heading" aria-hidden="true">{{ heading }}</div>
        }
        <div>{{ text() }}</div>
    `,
    styleUrl: './tooltip.component.scss',
})
export class TooltipComponent {
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    readonly id = `gg-tooltip-${++tooltipCount}`;
    readonly heading = input<string | null>(null);
    readonly text = input.required<string>();

    /** To call once the texts are rendered: the place depends on the size. */
    showNear(anchor: Element) {
        this.element.showPopover();
        const { clientWidth: width, clientHeight: height } = this.element.ownerDocument.documentElement;
        const { left, top } = getTooltipPosition(anchor.getBoundingClientRect(), this.element.getBoundingClientRect(), { width, height });
        this.element.style.left = `${left}px`;
        this.element.style.top = `${top}px`;
    }
}
