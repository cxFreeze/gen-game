import { Component } from '@angular/core';
import { PanelComponent } from '../../../../shared/panel/panel.component';
import { ControlsListComponent } from '../../controls-list/controls-list.component';

/** The keys, on screen until the game has seen the main ones used. */
@Component({
    selector: 'gg-controls-hint',
    imports: [ControlsListComponent, PanelComponent],
    template: '<gg-panel><gg-controls-list /></gg-panel>',
    styleUrl: './controls-hint.component.scss',
})
export class ControlsHintComponent {}
