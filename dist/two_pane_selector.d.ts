export interface TwoPaneSelectorOptions<T> {
    dom: HTMLElement;
    availableItems: T[];
    selectedItems?: T[];
    renderItem: (item: T) => string;
    getItemId: (item: T) => string;
    getItemLabel?: (item: T) => string;
    addButtonTitle?: string;
    removeButtonTitle?: string;
    leftTitle?: string;
    rightTitle?: string;
    multiple?: boolean;
    transferMode?: "move" | "clone";
    sortable?: boolean;
    onChange?: (selected: T[]) => void;
    onReorder?: (selected: T[]) => void;
}
export declare class TwoPaneSelector<T> {
    dom: HTMLElement;
    options: TwoPaneSelectorOptions<T>;
    private available;
    private selected;
    private readonly statusId;
    private dragId;
    constructor(options: TwoPaneSelectorOptions<T>);
    get selectedItems(): T[];
    setAvailableItems(items: T[]): void;
    setSelectedItems(items: T[]): void;
    destroy(): void;
    private render;
    private renderPane;
    private handleItemClick;
    private handleItemKeyDown;
    private handleAdd;
    private handleRemove;
    private reorder;
    private handleDragStart;
    private handleDragOver;
    private handleDrop;
    private clearDragState;
    private getSelectedIds;
    private getItemLabel;
    private findItemButton;
    private focusItem;
    private updateButtons;
    private notifyChange;
    private announce;
}
//# sourceMappingURL=two_pane_selector.d.ts.map