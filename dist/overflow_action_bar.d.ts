import { ApplicationMenuController } from "./application_menu_controller.js";
import { ActionToolbar } from "./action_toolbar.js";
import type { ToolbarAction } from "./action_toolbar.js";
export interface OverflowActionBarOptions {
    label?: string;
    overflowLabel?: string;
    actions?: readonly ToolbarAction[];
}
/** Adaptive action placement. ActionToolbar remains the only toolbar renderer. */
export declare class OverflowActionBar {
    readonly element: HTMLElement;
    readonly toolbar: ActionToolbar;
    readonly trigger: HTMLButtonElement;
    readonly menuController: ApplicationMenuController;
    private readonly controller;
    private readonly triggerLabel;
    private readonly overflowLabel;
    private observer;
    private frame;
    private fallbackTimer;
    private fontSet;
    private actions;
    private visibleIds;
    private menuSnapshot;
    private pendingFocusId;
    private refreshing;
    private activating;
    private destroyed;
    private readonly onFontsReady;
    constructor(options?: OverflowActionBarOptions);
    getVisibleActions(): readonly ToolbarAction[];
    getHiddenActions(): readonly ToolbarAction[];
    getHiddenActionIds(): string[];
    setActions(actions: readonly ToolbarAction[]): void;
    update(id: string, patch: Partial<Omit<ToolbarAction, "id">>): boolean;
    /** Re-measure after mounting or an explicit layout/font change. */
    refresh(): void;
    destroy(): void;
    private hiddenActions;
    private hiddenMenuItems;
    private restoreActivationFocus;
    private updateTrigger;
    private focusedToolbarId;
    private availableWidth;
    private renderedWidth;
    private requiredWidth;
    private schedule;
}
//# sourceMappingURL=overflow_action_bar.d.ts.map