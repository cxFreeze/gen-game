interface Box {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

interface Size {
    readonly width: number;
    readonly height: number;
}

/** Pixels between the tooltip and its element, and between the tooltip and the edges of the viewport. */
const gap = 8;

function clamp(value: number, max: number) {
    return Math.max(gap, Math.min(value, max - gap));
}

/** Centered above the element, below it when there is no room, and always inside the viewport. */
export function getTooltipPosition(anchor: Box, tooltip: Size, viewport: Size) {
    const above = anchor.top - gap - tooltip.height;
    const top = above >= gap ? above : anchor.top + anchor.height + gap;
    return {
        left: clamp(anchor.left + (anchor.width - tooltip.width) / 2, viewport.width - tooltip.width),
        top: clamp(top, viewport.height - tooltip.height),
    };
}
