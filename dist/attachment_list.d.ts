export interface AttachmentItem {
    id: string;
    name: string;
    size?: number;
    type?: string;
    url?: string;
}
export interface AttachmentListOptions {
    dom: HTMLElement;
    items?: AttachmentItem[];
    label?: string;
    emptyMessage?: string;
    disabled?: boolean;
    onChange?: (items: AttachmentItem[]) => void;
    onRemove?: (item: AttachmentItem) => void;
    onOpen?: (item: AttachmentItem) => void;
}
export declare class AttachmentList {
    readonly dom: HTMLElement;
    private items;
    private readonly options;
    private readonly statusId;
    private disabled;
    constructor(options: AttachmentListOptions);
    getValue(): AttachmentItem[];
    setItems(items: AttachmentItem[]): void;
    setDisabled(disabled: boolean): void;
    destroy(): void;
    private render;
    private renderItem;
    private remove;
}
//# sourceMappingURL=attachment_list.d.ts.map