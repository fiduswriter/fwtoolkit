import { Dialog } from "./dialog.js";
export interface ActionChoice {
    id: string;
    label: string;
    description?: string;
    disabled?: boolean;
}
export type ActionChooserResult = {
    status: "selected";
    choice: ActionChoice;
} | {
    status: "cancelled";
};
export interface ActionChooserDialogOptions {
    title?: string;
    description?: string;
    choices: readonly ActionChoice[];
    cancelText?: string;
    emptyMessage?: string;
    width?: number;
}
/** An accessible action list that resolves to a host-owned choice. */
export declare class ActionChooserDialog {
    private readonly options;
    private session;
    constructor(options: ActionChooserDialogOptions);
    get dialog(): Dialog | null;
    init(): Promise<ActionChooserResult>;
    cancel(): void;
    close(): void;
    destroy(): void;
    private renderChoices;
    private navigate;
    private finish;
}
//# sourceMappingURL=action_chooser_dialog.d.ts.map