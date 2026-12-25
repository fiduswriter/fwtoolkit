export type ClipboardCopyResult = {
    ok: true;
    method: "clipboard-api" | "exec-command";
    htmlCopied: boolean;
} | {
    ok: false;
    error: unknown;
};
export interface ClipboardHelperOptions {
    onSuccess?: (result: Extract<ClipboardCopyResult, {
        ok: true;
    }>) => void;
    onError?: (error: unknown, result: Extract<ClipboardCopyResult, {
        ok: false;
    }>) => void;
}
/** Clipboard access with notification hooks and a DOM-based fallback. */
export declare class ClipboardHelper {
    private readonly options;
    constructor(options?: ClipboardHelperOptions);
    copy(text: string, html?: string): Promise<ClipboardCopyResult>;
    private succeed;
}
//# sourceMappingURL=clipboard.d.ts.map