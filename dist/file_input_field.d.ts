export type FileInputValidationResult = boolean | string | {
    valid: boolean;
    message?: string;
};
export interface FileInputValidation {
    valid: boolean;
    message: string;
}
export interface FileInputFieldOptions {
    id?: string;
    name?: string;
    label?: string;
    description?: string;
    accept?: string;
    multiple?: boolean;
    disabled?: boolean;
    busy?: boolean;
    initialFiles?: readonly File[];
    validate?: (files: File[]) => FileInputValidationResult;
    /** Replaces the native picker. Return files directly, or call setFiles()
     * later from a host-owned picker. Returning nothing leaves the selection
     * unchanged. */
    onPick?: () => File[] | Promise<File[] | void> | void;
    onChange?: (files: File[], validation: FileInputValidation) => void;
}
/** A labelled native file input with a safely rendered selection summary. */
export declare class FileInputField {
    readonly element: HTMLDivElement;
    readonly input: HTMLInputElement;
    private readonly options;
    private readonly id;
    private readonly descriptionId;
    private readonly errorId;
    private readonly label;
    private readonly description;
    private readonly error;
    private readonly selection;
    private readonly clearButton;
    private readonly resetButton;
    private readonly initialFiles;
    private files;
    private disabled;
    private busy;
    private errorMessage;
    private destroyed;
    private readonly handleChange;
    private readonly handlePick;
    constructor(options?: FileInputFieldOptions);
    private makeButton;
    private limitFiles;
    private validate;
    private commit;
    private notifyChange;
    private pickFiles;
    private renderSelection;
    private updateState;
    getFiles(): File[];
    /** Programmatically replace the selection without firing onChange. */
    setFiles(files: readonly File[]): FileInputValidation;
    clear(): void;
    reset(): void;
    setDisabled(disabled: boolean): void;
    setBusy(busy: boolean): void;
    setError(message: string): void;
    destroy(): void;
}
//# sourceMappingURL=file_input_field.d.ts.map