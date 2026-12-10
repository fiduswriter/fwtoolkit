import { Dialog } from "./dialog.js";
import { FormErrorItem } from "./form_error_summary.js";
export interface ActionFieldAdapter<T> {
    /** A detached element that is moved into the dialog for each session. */
    element: HTMLElement;
    read: () => T;
    setDisabled?: (disabled: boolean) => void;
    cleanup?: () => void;
}
export type ActionDialogRenderer = (body: HTMLElement) => void | (() => void);
export type ActionDialogReader<T> = (body: HTMLElement) => T;
export type ActionDialogDisabler = (body: HTMLElement, disabled: boolean) => void;
export type ActionSubmitResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    message?: string;
    errors?: FormErrorItem[];
};
export type ActionDialogResult<T> = {
    status: "submitted";
    value: T;
} | {
    status: "cancelled";
} | {
    status: "closed";
};
interface ActionDialogBaseOptions<T> {
    title?: string;
    description?: string;
    submitText?: string;
    cancelText?: string;
    busyText?: string;
    errorMessage?: string;
    width?: number;
    onSubmit: (values: T) => ActionSubmitResult<T> | Promise<ActionSubmitResult<T>>;
}
export type ActionDialogOptions<T> = ActionDialogBaseOptions<T> & ({
    fields: ActionFieldAdapter<T>;
    render?: never;
    read?: never;
    setDisabled?: never;
} | {
    fields?: never;
    render: ActionDialogRenderer;
    read: ActionDialogReader<T>;
    setDisabled?: ActionDialogDisabler;
});
/** Generic asynchronous form shell. The host owns fields and the submit operation. */
export declare class ActionDialog<T> {
    private readonly options;
    private session;
    constructor(options: ActionDialogOptions<T>);
    get dialog(): Dialog | null;
    init(): Promise<ActionDialogResult<T>>;
    cancel(): void;
    close(): void;
    destroy(): void;
    private buttons;
    private renderFields;
    private bind;
    private read;
    private submit;
    private showMessage;
    private setBusy;
    private finish;
}
export {};
//# sourceMappingURL=action_dialog.d.ts.map