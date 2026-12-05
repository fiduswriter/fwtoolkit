import { gettext } from "../settings.js";
const abortError = () => {
    if (typeof DOMException !== "undefined") {
        return new DOMException("The save was cancelled.", "AbortError");
    }
    const error = new Error("The save was cancelled.");
    error.name = "AbortError";
    return error;
};
const isAbortError = (error) => typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError";
const getExtension = (fileName) => {
    const base = fileName.split(/[\\/]/).pop() ?? fileName;
    const dot = base.lastIndexOf(".");
    return dot > 0 ? base.slice(dot) : undefined;
};
const pickerOptions = (fileName, mimeType) => {
    const options = { suggestedName: fileName };
    const extension = getExtension(fileName);
    if (mimeType && extension) {
        options.types = [
            {
                description: gettext("File"),
                accept: { [mimeType]: [extension] }
            }
        ];
    }
    return options;
};
const waitForPromise = (promise, signal) => {
    if (!signal) {
        return promise;
    }
    return new Promise((resolve, reject) => {
        const onAbort = () => {
            signal.removeEventListener("abort", onAbort);
            reject(abortError());
        };
        signal.addEventListener("abort", onAbort, { once: true });
        promise.then(value => {
            signal.removeEventListener("abort", onAbort);
            resolve(value);
        }, error => {
            signal.removeEventListener("abort", onAbort);
            reject(error);
        });
        if (signal.aborted) {
            signal.removeEventListener("abort", onAbort);
            reject(abortError());
        }
    });
};
const downloadBlob = (blob, fileName, signal) => {
    if (signal?.aborted) {
        return { status: "cancelled" };
    }
    if (typeof document === "undefined" ||
        !document.body ||
        typeof URL.createObjectURL !== "function") {
        return {
            status: "error",
            error: new Error("Anchor downloads are not available.")
        };
    }
    let url;
    try {
        url = URL.createObjectURL(blob);
    }
    catch (error) {
        return { status: "error", error };
    }
    const anchor = document.createElement("a");
    let revoked = false;
    const revoke = () => {
        if (!revoked) {
            URL.revokeObjectURL(url);
            revoked = true;
        }
    };
    try {
        anchor.href = url;
        anchor.download = fileName;
        anchor.style.display = "none";
        anchor.setAttribute("aria-hidden", "true");
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(revoke, 0);
        return { status: "saved", method: "download", fileName };
    }
    catch (error) {
        anchor.remove();
        revoke();
        return { status: "error", error };
    }
};
/** Save a File or Blob with the native save picker when available. Cancellation
 * is returned as a result; other failures are returned rather than thrown. */
export const saveFile = async (data, options = {}) => {
    if (options.signal?.aborted) {
        return { status: "cancelled" };
    }
    const fileName = options.fileName ??
        (typeof File !== "undefined" && data instanceof File ? data.name : "");
    if (!fileName) {
        return {
            status: "error",
            error: new TypeError("A fileName is required when saving a Blob.")
        };
    }
    const mimeType = options.mimeType ?? data.type;
    const blob = options.mimeType && options.mimeType !== data.type
        ? data.slice(0, data.size, options.mimeType)
        : data;
    const picker = typeof window === "undefined"
        ? undefined
        : window.showSaveFilePicker;
    if (typeof picker !== "function") {
        return downloadBlob(blob, fileName, options.signal);
    }
    const throwIfAborted = () => {
        if (options.signal?.aborted) {
            throw abortError();
        }
    };
    let writable;
    try {
        const handle = await waitForPromise(picker(pickerOptions(fileName, mimeType)), options.signal);
        throwIfAborted();
        writable = await waitForPromise(handle.createWritable(), options.signal);
        throwIfAborted();
        let writeError;
        let failed = false;
        try {
            await waitForPromise(writable.write(blob), options.signal);
            throwIfAborted();
        }
        catch (error) {
            if (isAbortError(error)) {
                throw error;
            }
            failed = true;
            writeError = error;
        }
        let closeError;
        let closeFailed = false;
        try {
            await waitForPromise(writable.close(), options.signal);
        }
        catch (error) {
            if (isAbortError(error)) {
                throw error;
            }
            closeFailed = true;
            closeError = error;
        }
        writable = undefined;
        throwIfAborted();
        if (failed) {
            throw writeError;
        }
        if (closeFailed) {
            throw closeError;
        }
        return { status: "saved", method: "picker", fileName };
    }
    catch (error) {
        if (writable?.abort) {
            try {
                void Promise.resolve(writable.abort()).catch(() => undefined);
            }
            catch {
                // The stream may already be closed or aborted by the browser.
            }
        }
        return isAbortError(error)
            ? { status: "cancelled" }
            : { status: "error", error };
    }
};
/** Save a Blob under an explicit filename and preserve its supplied extension. */
export const saveBlob = (blob, options) => saveFile(blob, options);
//# sourceMappingURL=save.js.map