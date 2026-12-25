export interface MediaCardMetadataEntry {
    label: string;
    value: string;
}
export type MediaCardMetadata = Readonly<Record<string, string>> | readonly MediaCardMetadataEntry[];
export interface MediaCardAction {
    label: string;
    onAction: (item: MediaCardItem, event: MouseEvent) => void;
}
export interface MediaCardItem {
    id: string;
    title: string;
    image?: string | null;
    imageAlt?: string;
    metadata?: MediaCardMetadata;
    disabled?: boolean;
    loading?: boolean;
    error?: string | null;
    action?: MediaCardAction;
    /**
     * Several actions behind a menu button.
     *
     * Mutually exclusive with {@link MediaCardItem.action}.
     */
    actions?: MediaCardAction[];
}
export interface MediaCardGridOptions {
    id?: string;
    items?: readonly MediaCardItem[];
    selected?: string | readonly string[] | null;
    multiple?: boolean;
    label?: string;
    loading?: boolean;
    error?: string | null;
    emptyMessage?: string;
    onSelect?: (selectedIds: string[]) => void;
}
export interface MediaCardGridRefreshOptions {
    items?: readonly MediaCardItem[];
    selected?: string | readonly string[] | null;
    loading?: boolean;
    error?: string | null;
}
/** Responsive media-card layout and selection; the host owns all media data. */
export declare class MediaCardGrid {
    readonly element: HTMLElement;
    private readonly id;
    private readonly label;
    private readonly emptyMessage;
    private readonly multiple;
    private readonly onSelect;
    private readonly statusElement;
    private readonly listElement;
    private items;
    private itemsById;
    private selected;
    private loading;
    private error;
    private pendingFocus;
    private destroyed;
    constructor(options?: MediaCardGridOptions);
    getSelected(): string[];
    setSelected(selection: string | readonly string[] | null): void;
    setItems(items: readonly MediaCardItem[]): void;
    refresh(options?: MediaCardGridRefreshOptions): void;
    destroy(): void;
    private replaceItems;
    private normalizeSelection;
    private render;
    private renderActionMenu;
    private renderCard;
    private updateSelectionAttributes;
    /** Open or close the action menu of a card. */
    private toggleActionMenu;
    /** Close every open action menu. */
    private closeActionMenus;
    private selectByUser;
    private getFocusTarget;
    private restoreFocus;
    private readonly onFocusOut;
    private readonly onClick;
    private readonly onKeydown;
    private readonly onImageError;
}
//# sourceMappingURL=media_card_grid.d.ts.map