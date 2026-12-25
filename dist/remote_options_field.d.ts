export interface RemoteOption {
    value: string;
    label: string;
    description?: string;
}
export type RemoteOptionsLoader = (query: string, signal: AbortSignal) => Promise<RemoteOption[]>;
export interface RemoteOptionsFieldOptions {
    dom: HTMLElement;
    loadOptions: RemoteOptionsLoader;
    /** Selection is controlled: accept a choice by passing it to setValue(). */
    value?: RemoteOption | null;
    label?: string;
    placeholder?: string;
    hint?: string;
    name?: string;
    debounceMs?: number;
    minQueryLength?: number;
    disabled?: boolean;
    busy?: boolean;
    onChange?: (value: RemoteOption | null) => void;
    onError?: (error: unknown) => void;
}
export declare class RemoteOptionsField {
    readonly element: HTMLElement;
    private readonly options;
    private readonly id;
    private readonly input;
    private readonly hiddenInput;
    private readonly popup;
    private readonly listbox;
    private readonly stateElement;
    private readonly statusElement;
    private readonly retryButton;
    private readonly clearButton;
    private readonly listenerController;
    private readonly debounceMs;
    private readonly minQueryLength;
    private selected;
    private availableOptions;
    private query;
    private lastQuery;
    private state;
    private activeIndex;
    private pendingActive;
    private open;
    private disabled;
    private busy;
    private requestGeneration;
    private controller;
    private timer;
    private destroyed;
    constructor(options: RemoteOptionsFieldOptions);
    getValue(): RemoteOption | null;
    setValue(value: RemoteOption | null): void;
    setDisabled(disabled: boolean): void;
    setBusy(busy: boolean): void;
    focus(): void;
    retry(): void;
    destroy(): void;
    private search;
    private startRequest;
    private handleFailure;
    private isCurrent;
    private cancelRequests;
    private handleKeydown;
    private setActiveIndex;
    private updateActiveOption;
    private choose;
    private closePopup;
    private renderOptions;
    private render;
    private stateMessage;
    private statusMessage;
}
//# sourceMappingURL=remote_options_field.d.ts.map