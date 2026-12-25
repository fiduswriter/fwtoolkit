import { gettext } from "./settings.js";
import { addProgress } from "./progress_task.js";
export class WaitForElementError extends Error {
    constructor(message) {
        super(message);
        this.name = "WaitForElementError";
    }
}
export class WaitForElementTimeoutError extends WaitForElementError {
    constructor(selector, timeout) {
        super(`Timed out after ${timeout} ms waiting for "${selector}".`);
        this.name = "WaitForElementTimeoutError";
        this.selector = selector;
        this.timeout = timeout;
    }
}
export class WaitForElementAbortError extends WaitForElementError {
    constructor(reason) {
        super(gettext("Waiting for the element was cancelled."));
        this.name = "WaitForElementAbortError";
        this.reason = reason;
    }
}
/** Wait for a matching element, with bounded observer/timer lifetime. */
export const waitForElement = (selector, options = {}) => new Promise((resolve, reject) => {
    const timeout = options.timeout ?? 5000;
    if (!Number.isFinite(timeout) || timeout < 0) {
        throw new RangeError("timeout must be a non-negative finite number.");
    }
    const signal = options.signal;
    if (signal?.aborted) {
        reject(new WaitForElementAbortError(signal.reason));
        return;
    }
    const root = options.root ?? document;
    const existing = root.querySelector(selector);
    if (existing) {
        resolve(existing);
        return;
    }
    let observer;
    let timer;
    let settled = false;
    const cleanup = () => {
        if (timer !== undefined) {
            window.clearTimeout(timer);
            timer = undefined;
        }
        observer?.disconnect();
        observer = undefined;
        signal?.removeEventListener("abort", onAbort);
    };
    const finish = (callback) => {
        if (settled) {
            return;
        }
        settled = true;
        cleanup();
        callback();
    };
    const check = () => {
        const element = root.querySelector(selector);
        if (element) {
            finish(() => resolve(element));
        }
    };
    const onAbort = () => finish(() => reject(new WaitForElementAbortError(signal?.reason)));
    if (typeof MutationObserver === "undefined") {
        reject(new WaitForElementError("waitForElement requires MutationObserver."));
        return;
    }
    timer = window.setTimeout(() => {
        finish(() => reject(new WaitForElementTimeoutError(selector, timeout)));
    }, timeout);
    observer = new MutationObserver(check);
    observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true
    });
    signal?.addEventListener("abort", onAbort, { once: true });
    // Cover a selector implementation that changes the DOM during lookup.
    check();
});
export class ProgressCancelledError extends Error {
    constructor(reason) {
        super(gettext("The operation was cancelled."));
        this.name = "ProgressCancelledError";
        this.reason = reason;
    }
}
const cancellationError = (reason) => reason instanceof ProgressCancelledError
    ? reason
    : new ProgressCancelledError(reason);
/** Run promise-based work while a ProgressTask reports its progress. UI and
 * external cancellation share one AbortSignal passed to the work function. */
export const runWithProgress = async (work, options) => {
    const externalSignal = options.signal;
    if (externalSignal?.aborted) {
        throw cancellationError(externalSignal.reason);
    }
    const controller = new AbortController();
    let rejectCancellation = () => { };
    const cancellation = new Promise((_resolve, reject) => {
        rejectCancellation = reject;
    });
    const handleAbort = () => rejectCancellation(cancellationError(controller.signal.reason));
    controller.signal.addEventListener("abort", handleAbort, { once: true });
    const handleExternalAbort = () => controller.abort(externalSignal?.reason);
    externalSignal?.addEventListener("abort", handleExternalAbort, { once: true });
    let task;
    try {
        task = addProgress(options.type ?? "info", options.title, {
            message: options.message,
            percentage: options.percentage ?? null,
            cancelable: options.cancelable,
            autoClose: options.autoClose,
            dismissable: options.dismissable,
            onCancel: () => {
                try {
                    options.onCancel?.();
                }
                finally {
                    controller.abort(new ProgressCancelledError());
                }
            }
        });
    }
    catch (error) {
        controller.signal.removeEventListener("abort", handleAbort);
        externalSignal?.removeEventListener("abort", handleExternalAbort);
        throw error;
    }
    try {
        return await Promise.race([
            Promise.resolve().then(() => work({
                report: (percentage, message) => {
                    task.update(percentage, message);
                    options.onProgress?.(percentage, message);
                },
                signal: controller.signal
            })),
            cancellation
        ]);
    }
    finally {
        controller.signal.removeEventListener("abort", handleAbort);
        externalSignal?.removeEventListener("abort", handleExternalAbort);
        task.close();
    }
};
//# sourceMappingURL=async_utils.js.map