export interface OneTimeCodeFieldOptions {
    id?: string;
    name?: string;
    label?: string;
    description?: string;
    length?: number;
    disabled?: boolean;
    busy?: boolean;
    resendAfter?: number;
    onChange?: (value: string) => void;
    onComplete?: (code: string) => void | Promise<void>;
    onResend?: () => void | Promise<void>;
}
/** A single numeric input for one-time codes. Completed codes are cleared from
 * the DOM immediately and are never retained by the component. */
export declare class OneTimeCodeField {
    readonly element: HTMLDivElement;
    readonly input: HTMLInputElement;
    private readonly options;
    private readonly length;
    private readonly descriptionId;
    private readonly errorId;
    private readonly description;
    private readonly error;
    private readonly resendSlot;
    private readonly resendButton;
    private disabled;
    private busy;
    private readonly resendAfter;
    private resendRemaining;
    private resendTimer;
    private destroyed;
    private readonly handleInput;
    private readonly handlePaste;
    private readonly handleKeydown;
    private readonly handleResend;
    constructor(options?: OneTimeCodeFieldOptions);
    private sanitize;
    private complete;
    private startResendCountdown;
    private updateResendButton;
    private updateState;
    get value(): string;
    clear(): void;
    setDisabled(disabled: boolean): void;
    setBusy(busy: boolean): void;
    setError(message: string): void;
    private setSelectionRange;
    destroy(): void;
}
//# sourceMappingURL=one_time_code_field.d.ts.map