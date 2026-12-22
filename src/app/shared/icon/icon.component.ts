import { Component, computed, input } from '@angular/core';
import { iconBitmaps, iconColors, type IconName } from './icon-bitmaps';

interface IconPath {
    readonly color: string;
    readonly path: string;
}

const paths = new Map<IconName, readonly IconPath[]>();

/** One path per color, made of the rows of neighboring pixels. */
function getPaths(name: IconName): readonly IconPath[] {
    let icon = paths.get(name);
    if (!icon) {
        const pathsByColor = new Map<string, string>();
        iconBitmaps[name].forEach((row, y) => {
            for (const { 0: pixels, index } of row.matchAll(/([a-z])\1*/g)) {
                const color = iconColors[pixels[0]];
                pathsByColor.set(color, `${pathsByColor.get(color) ?? ''}M${index} ${y}h${pixels.length}v1h-${pixels.length}z`);
            }
        });
        icon = [...pathsByColor].map(([color, path]) => ({ color, path }));
        paths.set(name, icon);
    }
    return icon;
}

/** A decorative pixel icon, one line high: the text beside it carries the meaning. */
@Component({
    selector: 'gg-icon',
    host: { 'aria-hidden': 'true' },
    template: `
        <svg viewBox="0 0 12 12" focusable="false">
            @for (part of parts(); track part.color) {
                <path [attr.fill]="part.color" [attr.d]="part.path" />
            }
        </svg>
    `,
    styleUrl: './icon.component.scss',
})
export class IconComponent {
    readonly name = input.required<IconName>();
    protected readonly parts = computed(() => getPaths(this.name()));
}
