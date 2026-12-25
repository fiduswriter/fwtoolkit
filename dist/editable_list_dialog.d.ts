import { ActionDialogResult } from "./action_dialog.js";
import { Dialog } from "./dialog.js";
export interface EditableListItem {
    id: string;
    label: string;
}
export type EditableListEntry = string | EditableListItem;
export type EditableListValidationResult = string | false | null | undefined | void;
export interface EditableListDialogOptions {
    title?: string;
    description?: string;
    itemLabel?: string;
    initialItems?: readonly EditableListEntry[];
    addText?: string;
    submitText?: string;
    cancelText?: string;
    emptyMessage?: string;
    duplicateMessage?: string | ((value: string) => string);
    validateItem?: (value: string, index: number) => EditableListValidationResult;
}
export type EditableListDialogResult = ActionDialogResult<EditableListEntry[]>;
/** Add, rename and remove named items, preserving IDs where supplied. */
export declare class EditableListDialog {
    private readonly options;
    private readonly action;
    private entries;
    private useIds;
    private listId;
    constructor(options?: EditableListDialogOptions);
    get dialog(): Dialog | null;
    init(): Promise<EditableListDialogResult>;
    cancel(): void;
    close(): void;
    destroy(): void;
    private render;
    private renderItems;
    private add;
    private remove;
    private read;
    private validate;
}
//# sourceMappingURL=editable_list_dialog.d.ts.map