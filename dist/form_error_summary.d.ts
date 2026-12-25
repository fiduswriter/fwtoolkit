import { InlineStatus, InlineStatusLive } from "./inline_status.js";
export interface FormErrorItem {
    fieldId: string;
    message: string;
}
export interface FormErrorSummaryOptions {
    title?: string;
    live?: InlineStatusLive;
    errors?: FormErrorItem[];
    focusFirstInvalid?: boolean;
}
/** An error announcement whose items link to and describe invalid fields. */
export declare class FormErrorSummary {
    readonly element: HTMLElement;
    readonly status: InlineStatus;
    private readonly listElement;
    private readonly title;
    private readonly focusFirstInvalid;
    private readonly fields;
    private destroyed;
    constructor(options?: FormErrorSummaryOptions);
    setErrors(items: FormErrorItem[], focusFirstInvalid?: boolean): void;
    setMessage(message: string): void;
    clear(): void;
    destroy(): void;
    private describeField;
    private restoreFields;
}
//# sourceMappingURL=form_error_summary.d.ts.map