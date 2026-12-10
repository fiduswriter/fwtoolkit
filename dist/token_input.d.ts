export interface TokenInputToken {
    id: string;
    label: string;
}
export interface TokenInputChange {
    type: "add" | "remove" | "clear";
    added?: TokenInputToken[];
    removed?: TokenInputToken;
}
export type TokenInputErrorCode = "duplicate" | "invalid-token" | "max-tokens";
export interface TokenInputError {
    code: TokenInputErrorCode;
    message: string;
    labels?: string[];
}
export interface TokenInputOptions {
    dom: HTMLElement;
    value?: readonly TokenInputToken[];
    label?: string;
    placeholder?: string;
    hint?: string;
    separators?: string | readonly string[] | RegExp;
    maxTokens?: number;
    disabled?: boolean;
    busy?: boolean;
    /** The host creates every stable token ID and accepts the resulting state. */
    createToken: (label: string) => TokenInputToken;
    onChange?: (value: TokenInputToken[], change: TokenInputChange) => void;
    onError?: (error: TokenInputError) => void;
}
export declare class TokenInput {
    readonly element: HTMLElement;
    private readonly id;
    private readonly options;
    private readonly listenerController;
    private readonly tokenList;
    private readonly input;
    private readonly errorElement;
    private readonly statusElement;
    private readonly separatorPattern;
    private tokens;
    private readonly maxTokens;
    private disabled;
    private busy;
    private destroyed;
    constructor(options: TokenInputOptions);
    getValue(): TokenInputToken[];
    setValue(value: readonly TokenInputToken[]): void;
    clear(): void;
    setDisabled(disabled: boolean): void;
    setBusy(busy: boolean): void;
    focus(): void;
    destroy(): void;
    private createSeparatorPattern;
    private isSeparatorKey;
    private addLabels;
    private removeToken;
    private renderTokens;
    private updateControls;
    private clearError;
    private reportError;
}
//# sourceMappingURL=token_input.d.ts.map