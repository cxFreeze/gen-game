import { VirtualJoystick } from '@babylonjs/core/Misc/virtualJoystick.js';
import { Subject } from 'rxjs';

export class PlayerInputs {
    private static readonly disableJoystick = true;
    private static readonly pressedKeys = new Set<string>();
    private static readonly pressedPointers = new Set<number>();
    private static jUpArrowPressed = false;
    private static jDownArrowPressed = false;
    private static jLeftArrowPressed = false;
    private static jRightArrowPressed = false;
    private static cursorDirection = 0;
    private static controller: AbortController | undefined;
    private static joystick: VirtualJoystick | undefined;
    private static canvas: HTMLCanvasElement | undefined;
    private static isPaused = false;
    private static isSuspended = false;
    /** Keys pressed since the last frame, for the actions triggered once per press. */
    private static readonly newlyPressedKeys = new Set<string>();
    private static isRollTriggered = false;
    private static isInteractTriggered = false;

    static readonly firePressed = new Subject<number>();
    static readonly aimChanged = new Subject<number>();

    private static get isBlocked() {
        return this.isPaused || this.isSuspended;
    }

    static get forwardPressed() {
        return this.pressedKeys.has('ArrowUp') || this.pressedKeys.has('KeyW') || this.jUpArrowPressed;
    }

    static get backwardsPressed() {
        return this.pressedKeys.has('ArrowDown') || this.pressedKeys.has('KeyS') || this.jDownArrowPressed;
    }

    static get leftPressed() {
        return this.pressedKeys.has('ArrowLeft') || this.pressedKeys.has('KeyA') || this.jLeftArrowPressed;
    }

    static get rightPressed() {
        return this.pressedKeys.has('ArrowRight') || this.pressedKeys.has('KeyD') || this.jRightArrowPressed;
    }

    static init(canvas: HTMLCanvasElement) {
        this.dispose();
        this.canvas = canvas;
        this.controller = new AbortController();
        const options = { signal: this.controller.signal };

        if (!this.disableJoystick) {
            this.joystick = new VirtualJoystick(true);
            this.joystick.setJoystickSensibility(10);
        }

        canvas.addEventListener('pointerdown', event => {
            if (this.isBlocked || event.button !== 0) {
                return;
            }
            this.updateCursorDirection(event);
            this.pressedPointers.add(event.pointerId);
        }, options);
        const releasePointer = (event: PointerEvent) => this.pressedPointers.delete(event.pointerId);
        window.addEventListener('pointerup', releasePointer, options);
        window.addEventListener('pointercancel', releasePointer, options);
        canvas.addEventListener('pointermove', event => this.updateCursorDirection(event), options);

        window.addEventListener('keydown', event => {
            if (this.isBlocked || event.defaultPrevented || this.isInteractiveTarget(event)) {
                return;
            }
            if (!event.repeat && !this.pressedKeys.has(event.code)) {
                this.newlyPressedKeys.add(event.code);
            }
            this.pressedKeys.add(event.code);
        }, options);
        window.addEventListener('keyup', event => this.pressedKeys.delete(event.code), options);
        window.addEventListener('blur', () => this.resetPressedInputs(), options);
        window.addEventListener('focusin', event => {
            if (this.isInteractiveTarget(event)) {
                this.resetPressedInputs();
            }
        }, options);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.resetPressedInputs();
            }
        }, options);
    }

    static dispose() {
        this.isPaused = false;
        this.isSuspended = false;
        this.controller?.abort();
        this.controller = undefined;
        this.joystick?.releaseCanvas();
        this.joystick = undefined;
        this.canvas = undefined;
        this.resetPressedInputs();
        this.cursorDirection = 0;
    }

    static setPaused(isPaused: boolean) {
        this.isPaused = isPaused;
        this.resetPressedInputs();
    }

    /** Cuts the player's commands while the world keeps running, unlike a pause. */
    static setSuspended(isSuspended: boolean) {
        this.isSuspended = isSuspended;
        this.resetPressedInputs();
    }

    /** Reads the inputs of a new frame. A press of a one-shot key lasts until the next call. */
    static checkInputs() {
        if (!this.controller || this.isBlocked) {
            return;
        }
        this.isRollTriggered = this.newlyPressedKeys.has('Space');
        this.isInteractTriggered = this.newlyPressedKeys.has('KeyE');
        this.newlyPressedKeys.clear();
        if (this.pressedPointers.size > 0) {
            this.firePressed.next(this.cursorDirection);
        }
        const direction = this.joystick?.pressed ? this.joystick.deltaPosition : undefined;
        this.jUpArrowPressed = direction !== undefined && direction.y > 0.5;
        this.jDownArrowPressed = direction !== undefined && direction.y < -0.5;
        this.jLeftArrowPressed = direction !== undefined && direction.x < -0.5;
        this.jRightArrowPressed = direction !== undefined && direction.x > 0.5;
    }

    static getCommands() {
        return {
            forwardPressed: this.forwardPressed,
            backwardsPressed: this.backwardsPressed,
            leftPressed: this.leftPressed,
            rightPressed: this.rightPressed,
            aimDirection: this.cursorDirection,
            isFiring: this.pressedPointers.size > 0,
            rollPressed: this.isRollTriggered,
            interactPressed: this.isInteractTriggered,
        };
    }

    private static resetPressedInputs() {
        this.pressedKeys.clear();
        this.newlyPressedKeys.clear();
        this.isRollTriggered = false;
        this.isInteractTriggered = false;
        this.pressedPointers.clear();
        this.jUpArrowPressed = false;
        this.jDownArrowPressed = false;
        this.jLeftArrowPressed = false;
        this.jRightArrowPressed = false;
    }

    private static isInteractiveTarget(event: Event) {
        return event.composedPath().some(target => target instanceof HTMLElement
            && (target.isContentEditable || target.matches('button, input, textarea, select, a[href], [role="button"]')));
    }

    private static updateCursorDirection(event: PointerEvent) {
        if (!this.canvas || this.isBlocked) {
            return;
        }
        const bounds = this.canvas.getBoundingClientRect();
        const centerX = bounds.left + bounds.width / 2;
        const centerY = bounds.top + bounds.height / 2 * 0.95;
        const dx = event.clientX - centerX;
        const dy = centerY - event.clientY;
        this.cursorDirection = Math.atan2(dy, dx) - Math.PI / 2;
        this.aimChanged.next(this.cursorDirection);
    }
}
