export type AvatarLabelSize = "small" | "medium" | "large" | number;
export interface AvatarLabelValue {
    name: string;
    secondaryText?: string;
    /** HTTP(S), same-origin relative, blob, or base64 raster data URLs only. */
    src?: string;
    /** Explicit fallback; otherwise initials are derived from `name`. */
    initials?: string;
    accessibleName?: string;
    size?: AvatarLabelSize;
}
export interface AvatarLabelOptions extends AvatarLabelValue {
    dom: HTMLElement;
}
/** Avatar/name presentation with no user-store or provider dependencies. */
export declare class AvatarLabel {
    readonly dom: HTMLElement;
    readonly element: HTMLElement;
    private readonly imageElement;
    private readonly mediaElement;
    private readonly fallbackElement;
    private readonly nameElement;
    private readonly secondaryElement;
    private value;
    private renderVersion;
    private imageListeners;
    private destroyed;
    constructor(options: AvatarLabelOptions);
    getValue(): AvatarLabelValue;
    setValue(value: AvatarLabelValue): void;
    update(options: Partial<AvatarLabelValue>): void;
    destroy(): void;
    private render;
    private clearImageListeners;
}
//# sourceMappingURL=avatar_label.d.ts.map