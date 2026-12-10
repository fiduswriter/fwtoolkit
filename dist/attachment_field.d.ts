import { AttachmentItem } from "./attachment_list.js";
import { FileInputValidationResult } from "./file_input_field.js";
export interface AttachmentFieldOptions {
    dom: HTMLElement;
    label?: string;
    description?: string;
    accept?: string;
    multiple?: boolean;
    disabled?: boolean;
    items?: AttachmentItem[];
    initialFiles?: readonly File[];
    validate?: (files: File[]) => FileInputValidationResult;
    /** Replaces the native picker for hosts with their own file chooser. */
    onPick?: () => File[] | Promise<File[] | void> | void;
    /** Converts a newly selected file into the host-facing attachment value. */
    toAttachment?: (file: File) => Omit<AttachmentItem, "id"> & {
        id?: string;
    };
    onChange?: (items: AttachmentItem[]) => void;
    onRemove?: (item: AttachmentItem) => void;
    onOpen?: (item: AttachmentItem) => void;
    onFileAdded?: (file: File, item: AttachmentItem) => void;
}
/** A file picker and removable attachment list sharing one value. */
export declare class AttachmentField {
    readonly dom: HTMLElement;
    readonly element: HTMLDivElement;
    private readonly fileInput;
    private readonly attachmentList;
    private readonly options;
    private readonly initialFiles;
    private attachments;
    private disabled;
    private destroyed;
    private nextFileId;
    constructor(options: AttachmentFieldOptions);
    getValue(): AttachmentItem[];
    setItems(items: AttachmentItem[]): void;
    setDisabled(disabled: boolean): void;
    focus(): void;
    destroy(): void;
    private fileAttachment;
    private addFiles;
    private getFiles;
    private removeItem;
    private renderList;
}
//# sourceMappingURL=attachment_field.d.ts.map