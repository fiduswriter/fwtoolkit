export interface ImagePreviewValue {
    id: string;
    url: string;
    title?: string;
    alt: string;
    width?: number;
    height?: number;
}
export interface ImagePreviewFieldOptions {
    dom: HTMLElement;
    label?: string;
    value?: ImagePreviewValue | null;
    disabled?: boolean;
    chooseLabel?: string;
    onChoose?: () => Promise<ImagePreviewValue | null | undefined> | ImagePreviewValue | null | undefined;
    onChange?: (value: ImagePreviewValue | null) => void;
    onPreviewError?: (value: ImagePreviewValue) => void;
}
export declare class ImagePreviewField {
    readonly dom: HTMLElement;
    private value;
    private readonly options;
    private readonly id;
    private disabled;
    private busy;
    private destroyed;
    private requestId;
    private imageRequestId;
    private previewError;
    private loadError;
    constructor(options: ImagePreviewFieldOptions);
    getValue(): ImagePreviewValue | null;
    setValue(value: ImagePreviewValue | null): void;
    setDisabled(disabled: boolean): void;
    focus(): void;
    destroy(): void;
    private render;
    private remove;
    private updateAlternativeText;
    private choose;
}
//# sourceMappingURL=image_preview_field.d.ts.map