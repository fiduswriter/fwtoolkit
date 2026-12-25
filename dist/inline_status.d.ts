export type InlineStatusVariant = "neutral" | "success" | "warning" | "error";
export type InlineStatusLive = "off" | "polite" | "assertive";
export interface InlineStatusOptions {
    message?: string;
    variant?: InlineStatusVariant;
    live?: InlineStatusLive;
    className?: string;
}
/** Presentation-only status message with an optional live-region policy. */
export declare class InlineStatus {
    readonly element: HTMLElement;
    private readonly messageElement;
    private variant;
    private live;
    private destroyed;
    constructor(options?: InlineStatusOptions);
    setMessage(message: string): void;
    setVariant(variant: InlineStatusVariant): void;
    setLive(live: InlineStatusLive): void;
    update(options: InlineStatusOptions): void;
    destroy(): void;
}
//# sourceMappingURL=inline_status.d.ts.map