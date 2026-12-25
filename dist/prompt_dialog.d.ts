import { Dialog } from "./dialog.js";
export type PromptValidationResult = string | false | null | undefined | void;
export interface PromptDialogOptions {
    title?: string;
    label?: string;
    description?: string;
    detail?: string;
    value?: string;
    placeholder?: string;
    itemCount?: number;
    submitText?: string;
    cancelText?: string;
    required?: boolean;
    trim?: boolean;
    maxLength?: number;
    validate?: (value: string) => PromptValidationResult;
}
export type PromptDialogResult = {
    status: "submitted";
    value: string;
} | {
    status: "cancelled";
    reason: "cancel" | "close";
};
/** A small text prompt built on Dialog's rendering and focus lifecycle. */
export declare class PromptDialog {
    private readonly options;
    private session;
    constructor(options?: PromptDialogOptions);
    get dialog(): Dialog | null;
    init(): Promise<PromptDialogResult>;
    cancel(): void;
    close(): void;
    destroy(): void;
    private submit;
    private finish;
}
//# sourceMappingURL=prompt_dialog.d.ts.map