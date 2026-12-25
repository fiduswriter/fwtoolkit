export interface ResourceValue {
    id: string;
    title: string;
    url?: string;
    imageUrl?: string;
    metadata?: string;
}
export interface ResourceFieldOptions {
    dom: HTMLElement;
    label?: string;
    value?: ResourceValue | null;
    chooseLabel?: string;
    removeLabel?: string;
    placeholder?: string;
    disabled?: boolean;
    validate?: (value: ResourceValue) => string | null;
    onChoose?: () => Promise<ResourceValue | null | undefined> | ResourceValue | null | undefined;
    onChange?: (value: ResourceValue | null) => void;
}
export declare class ResourceField {
    readonly dom: HTMLElement;
    private value;
    private readonly options;
    private readonly id;
    private disabled;
    private busy;
    private destroyed;
    private requestId;
    private error;
    constructor(options: ResourceFieldOptions);
    getValue(): ResourceValue | null;
    setValue(value: ResourceValue | null): void;
    setDisabled(disabled: boolean): void;
    setBusy(busy: boolean): void;
    focus(): void;
    destroy(): void;
    private render;
    private remove;
    private choose;
}
//# sourceMappingURL=resource_field.d.ts.map