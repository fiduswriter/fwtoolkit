/** A visible command in an ActionToolbar. IDs must be unique and stable. */
export interface ToolbarAction {
    id: string;
    label: string;
    icon?: string;
    iconOnly?: boolean;
    tooltip?: string;
    disabled?: boolean;
    pressed?: boolean;
    /** Accessible label for the contiguous group containing this action. */
    group?: string;
    separatorBefore?: boolean;
    onActivate: () => void;
}
export interface ActionToolbarOptions {
    label?: string;
    orientation?: "horizontal" | "vertical";
    actions?: readonly ToolbarAction[];
}
/** Validate a bare Font Awesome icon name before it becomes a class name. */
export declare const normalizeIconName: (icon: unknown) => string | undefined;
/** The visible-action renderer for toolbars. Existing buttons are reused by ID. */
export declare class ActionToolbar {
    readonly element: HTMLElement;
    private readonly orientation;
    private readonly controller;
    private readonly records;
    private readonly segments;
    private actions;
    private destroyed;
    constructor(options?: ActionToolbarOptions);
    getActions(): readonly ToolbarAction[];
    getAction(id: string): Readonly<ToolbarAction> | undefined;
    getActionElement(id: string): HTMLButtonElement | undefined;
    setActions(actions: readonly ToolbarAction[]): void;
    update(id: string, patch: Partial<Omit<ToolbarAction, "id">>): boolean;
    destroy(): void;
    private createRecord;
    private updateRecord;
    private createSegments;
    private getFocusedActionId;
    private onClick;
    private onKeyDown;
}
//# sourceMappingURL=action_toolbar.d.ts.map