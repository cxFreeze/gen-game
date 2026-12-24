import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTypeScript } from './load-typescript.mjs';

const { getTooltipPosition } = loadTypeScript('../src/app/shared/tooltip/tooltip-position.ts');

test('a tooltip stays inside the viewport and beside its element', () => {
    const viewport = { width: 1280, height: 720 };
    const tooltip = { width: 280, height: 90 };
    const size = 44;
    for (const left of [0, 24, 640, 1236]) {
        for (const top of [0, 24, 360, 676]) {
            const position = getTooltipPosition({ left, top, width: size, height: size }, tooltip, viewport);
            assert.ok(position.left >= 0 && position.left + tooltip.width <= viewport.width, `${left}, ${top}`);
            assert.ok(position.top >= 0 && position.top + tooltip.height <= viewport.height, `${left}, ${top}`);
            assert.ok(position.top + tooltip.height <= top || position.top >= top + size, 'The element stays visible');
        }
    }
});
