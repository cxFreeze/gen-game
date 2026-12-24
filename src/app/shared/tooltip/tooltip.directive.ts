import type { ComponentRef } from '@angular/core';
import { Directive, ElementRef, inject, input, inputBinding, signal, ViewContainerRef } from '@angular/core';
import { TooltipComponent } from './tooltip.component';

/** Explains an element that has no action of its own, while the pointer is on it or while it has the focus. */
@Directive({
    selector: '[ggTooltip]',
    host: {
        'tabindex': '0',
        '[attr.aria-describedby]': 'tooltipId()',
        '(pointerenter)': 'show()',
        '(pointerleave)': 'hide()',
        '(focus)': 'onFocus()',
        '(blur)': 'hide()',
        // The focus is for the keyboard: a click must not leave it here.
        '(mousedown)': '$event.preventDefault()',
        // The key keeps its own effect, such as closing a dialog.
        '(document:keydown.escape)': 'hide()',
    },
})
export class TooltipDirective {
    private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    /** Next to the element, therefore inside its dialog: the rest of the page is inert while a dialog is open. */
    private readonly container = inject(ViewContainerRef);
    private tooltip: ComponentRef<TooltipComponent> | undefined;
    protected readonly tooltipId = signal<string | null>(null);
    readonly ggTooltip = input.required<string>();
    readonly ggTooltipHeading = input<string | null>(null);

    protected onFocus() {
        // The browser may only scroll to the element after this event.
        this.element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        this.show();
    }

    protected show() {
        if (this.tooltip) {
            return;
        }
        this.tooltip = this.container.createComponent(TooltipComponent, {
            bindings: [inputBinding('text', this.ggTooltip), inputBinding('heading', this.ggTooltipHeading)],
        });
        this.tooltip.changeDetectorRef.detectChanges();
        this.tooltip.instance.showNear(this.element);
        this.tooltipId.set(this.tooltip.instance.id);
    }

    protected hide() {
        this.tooltip?.destroy();
        this.tooltip = undefined;
        this.tooltipId.set(null);
    }
}
