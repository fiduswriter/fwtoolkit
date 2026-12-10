export type TreeViewSelectionMode = "single" | "multiple" | "none";
export interface TreeViewItem {
    id: string;
    label: string;
    children?: readonly TreeViewItem[];
    /** Show a disclosure for a node whose children are loaded on demand. */
    hasChildren?: boolean;
    /** Initial expansion state. Later setItems calls preserve user state. */
    expanded?: boolean;
    disabled?: boolean;
}
export type TreeViewChildrenLoader = (item: TreeViewItem, signal: AbortSignal) => readonly TreeViewItem[] | Promise<readonly TreeViewItem[]>;
export interface TreeViewOptions {
    dom: HTMLElement;
    id?: string;
    items?: readonly TreeViewItem[];
    selected?: string | readonly string[] | null;
    selectionMode?: TreeViewSelectionMode;
    expanded?: readonly string[];
    label?: string;
    initialFocus?: string | null;
    loadChildren?: TreeViewChildrenLoader;
    onSelect?: (selectedIds: string[]) => void;
}
/** A data-driven, accessible tree with optional lazy child loading. */
export declare class TreeView {
    readonly dom: HTMLElement;
    readonly id: string;
    private readonly selectionMode;
    private readonly loader;
    private readonly onSelect;
    private readonly label;
    private readonly ownsDomId;
    private roots;
    private nodes;
    private selected;
    private expanded;
    private loading;
    private loadErrors;
    private requests;
    private focusId;
    private announcement;
    private destroyed;
    constructor(options: TreeViewOptions);
    getSelected(): string[];
    setSelected(selection: string | readonly string[] | null): void;
    setItems(items: readonly TreeViewItem[]): void;
    expand(id: string): boolean;
    collapse(id: string): boolean;
    destroy(): void;
    private replaceItems;
    private reindex;
    private collectInitialExpansion;
    private pruneExpanded;
    private normalizeSelection;
    private canExpand;
    private visibleNodes;
    private render;
    private renderNodes;
    private updateSelectionAttributes;
    private selectByUser;
    private loadNodeIfNeeded;
    private finishLoad;
    private finishLoadError;
    private isCurrentRequest;
    private restartExpandedLoads;
    private cancelRequest;
    private cancelAllRequests;
    private announce;
    private isVisible;
    private getFocusedItemId;
    private findItemElement;
    private focusItem;
    private readonly onFocusIn;
    private readonly onClick;
    private readonly onKeydown;
}
//# sourceMappingURL=tree_view.d.ts.map