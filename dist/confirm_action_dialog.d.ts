import { Dialog } from "./dialog.js";
export interface ConfirmActionDialogOptions {
    title?: string;
    message?: string;
    detail?: string;
    itemCount?: number;
    itemName?: string;
    itemNamePlural?: string;
    confirmText?: string;
    cancelText?: string;
    destructive?: boolean;
    irreversible?: boolean;
    irreversibleWarning?: string;
}
export interface ConfirmActionDialogResult {
    confirmed: boolean;
    reason: "submit" | "cancel" | "close";
}
/** A confirmation preset; Dialog continues to own all close and focus behavior. */
export declare class ConfirmActionDialog {
    private readonly options;
    private session;
    constructor(options?: ConfirmActionDialogOptions);
    get dialog(): Dialog | null;
    init(): Promise<ConfirmActionDialogResult>;
    cancel(): void;
    close(): void;
    destroy(): void;
    private finish;
}
//# sourceMappingURL=confirm_action_dialog.d.ts.map