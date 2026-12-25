import { ProgressTaskType } from "./progress_task.js";
export interface WaitForElementOptions {
    root?: ParentNode;
    timeout?: number;
    signal?: AbortSignal;
}
export declare class WaitForElementError extends Error {
    constructor(message: string);
}
export declare class WaitForElementTimeoutError extends WaitForElementError {
    readonly selector: string;
    readonly timeout: number;
    constructor(selector: string, timeout: number);
}
export declare class WaitForElementAbortError extends WaitForElementError {
    readonly reason: unknown;
    constructor(reason?: unknown);
}
/** Wait for a matching element, with bounded observer/timer lifetime. */
export declare const waitForElement: <T extends Element = HTMLElement>(selector: string, options?: WaitForElementOptions) => Promise<T>;
export interface ProgressReporter {
    report: (percentage: number | null, message?: string) => void;
    readonly signal: AbortSignal;
}
export type ProgressWork<T> = (progress: ProgressReporter) => Promise<T>;
export interface RunWithProgressOptions {
    title: string;
    message?: string;
    type?: ProgressTaskType;
    percentage?: number | null;
    cancelable?: boolean;
    autoClose?: boolean | number;
    dismissable?: boolean;
    signal?: AbortSignal;
    onCancel?: () => void;
    onProgress?: (percentage: number | null, message?: string) => void;
}
export declare class ProgressCancelledError extends Error {
    readonly reason: unknown;
    constructor(reason?: unknown);
}
/** Run promise-based work while a ProgressTask reports its progress. UI and
 * external cancellation share one AbortSignal passed to the work function. */
export declare const runWithProgress: <T>(work: ProgressWork<T>, options: RunWithProgressOptions) => Promise<T>;
//# sourceMappingURL=async_utils.d.ts.map