import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/** Milliseconds before the first repetition, then between two of them. */
const repeatDelay = 400;
const repeatInterval = 90;

/** Repeats the action of a button for as long as it is held, until the button is disabled. */
@Directive({
    selector: 'button[ggHoldRepeat]',
    host: {
        '(pointerdown)': 'onPointerDown($event)',
        '(click)': 'onClick($event)',
        '(contextmenu)': 'stop()',
        '(window:pointerup)': 'stop()',
        '(window:pointercancel)': 'stop()',
        '(window:blur)': 'stop()',
    },
})
export class HoldRepeatDirective {
    private readonly button = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
    private timeout: ReturnType<typeof setTimeout> | undefined;
    readonly ggHoldRepeat = output<void>();

    constructor() {
        inject(DestroyRef).onDestroy(() => this.stop());
    }

    protected onPointerDown(event: PointerEvent) {
        if (event.button === 0) {
            this.repeat(repeatDelay);
        }
    }

    /** The keyboard repeats clicks by itself. The click that ends a pointer press has already been counted. */
    protected onClick(event: MouseEvent) {
        if (event.detail === 0) {
            this.ggHoldRepeat.emit();
        }
    }

    private repeat(delay: number) {
        this.stop();
        if (this.button.disabled) {
            return;
        }
        this.ggHoldRepeat.emit();
        this.timeout = setTimeout(() => this.repeat(repeatInterval), delay);
    }

    protected stop() {
        clearTimeout(this.timeout);
        this.timeout = undefined;
    }
}
