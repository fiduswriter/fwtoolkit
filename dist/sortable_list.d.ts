export interface SortableListItem {
    /** Stable, non-empty identity. It is never interpreted as a selector. */
    id: string;
    label: string;
    disabled?: boolean;
}
export interface SortableListOptions<T extends SortableListItem> {
    dom: HTMLElement;
    items: T[];
    /** Trusted HTML only. The default renderer escapes `item.label`. */
    renderItem?: (item: T, index: number) => string;
    onAdd?: () => void;
    onRemove?: (item: T) => void;
    onChange?: (items: T[]) => void;
    addLabel?: string;
    removeLabel?: string;
    label?: string;
    disabled?: boolean;
}
/**
 * Provider-neutral ordered list with pointer/native drag and keyboard reordering.
 * A new instance on the same host destroys the previous instance first.
 */
export declare class SortableList<T extends SortableListItem> {
    readonly dom: HTMLElement;
    readonly element: HTMLElement;
    private readonly options;
    private readonly listElement;
    private readonly emptyElement;
    private readonly liveElement;
    private readonly instructionsId;
    private readonly entryElements;
    private items;
    private disabled;
    private nativeDragId;
    private pointerDrag;
    private destroyed;
    constructor(options: SortableListOptions<T>);
    /** Return a shallow snapshot; callers cannot reorder the internal array. */
    getValue(): T[];
    /** Replace the value without firing `onChange`. Validation is atomic. */
    setValue(items: T[]): void;
    setDisabled(disabled: boolean): void;
    destroy(): void;
    private renderItems;
    private updateRow;
    private moveItemTo;
    private readonly handleClick;
    private readonly handleKeydown;
    private readonly handlePointerDown;
    private readonly handlePointerMove;
    private readonly handlePointerUp;
    private readonly handlePointerCancel;
    private cleanupPointerDrag;
    private readonly handleDragStart;
    private readonly handleDragOver;
    private readonly handleDrop;
    private readonly handleDragEnd;
    private clearDragState;
    private dropTargetAt;
    private positionFromPointer;
    private midpoint;
    private showDropTarget;
    private clearDropIndicator;
    private moveToDropTarget;
    private captureFocus;
    private restoreFocus;
    private announce;
}
//# sourceMappingURL=sortable_list.d.ts.map