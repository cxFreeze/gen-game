import { CubicEase, EasingFunction } from '@babylonjs/core/Animations/easing.js';

const ease = new CubicEase();
ease.setEasingMode(EasingFunction.EASINGMODE_EASEINOUT);

export class Anim {
    static cubicEaseInOut = ease;
}
