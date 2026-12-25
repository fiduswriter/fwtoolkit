export interface IconButtonGroupItem {
    id: string;
    label: string;
    icon?: string;
    tooltip?: string;
    showLabel?: boolean;
    disabled?: boolean;
    selected?: boolean;
    onActivate: () => void;
}
export interface IconButtonGroupOptions {
    label: string;
    items?: readonly IconButtonGroupItem[];
    selection?: "none" | "single" | "multiple";
    rovingFocus?: boolean;
}
/** Grouped native icon buttons with optional selection and roving focus. */
export declare class IconButtonGroup {
    readonly element: HTMLElement;
    private readonly selection;
    private readonly rovingFocus;
    private readonly controller;
    private readonly records;
    private items;
    private rovingId;
    private destroyed;
    constructor(options: IconButtonGroupOptions);
    getSelectedIds(): string[];
    getItemElement(id: string): HTMLButtonElement | undefined;
    setItems(items: readonly IconButtonGroupItem[]): void;
    update(id: string, patch: Partial<Omit<IconButtonGroupItem, "id">>): boolean;
    setSelected(id: string, selected: boolean): boolean;
    destroy(): void;
    private createRecord;
    private updateRecord;
    private updateTabStops;
    private onClick;
    private onKeyDown;
}
//# sourceMappingURL=icon_button_group.d.ts.map