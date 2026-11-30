import {gettext} from "../settings.js"

export interface SaveFileOptions {
    /** Exact filename, including its extension. Defaults to File.name. */
    fileName?: string
    /** Overrides the Blob MIME type without changing its bytes. */
    mimeType?: string
    signal?: AbortSignal
}

export interface SaveBlobOptions extends SaveFileOptions {
    fileName: string
}

export interface SaveFilePickerAcceptType {
    description?: string
    accept: Record<string, string[]>
}

export interface SaveFilePickerOptions {
    suggestedName?: string
    types?: SaveFilePickerAcceptType[]
}

export interface FileSystemWritableFileStream {
    write(data: Blob): Promise<void>
    close(): Promise<void>
    abort?(): Promise<void>
}

export interface SaveFileHandle {
    createWritable(): Promise<FileSystemWritableFileStream>
}

export type SaveFilePicker = (
    options?: SaveFilePickerOptions
) => Promise<SaveFileHandle>

export type SaveFileResult =
    | {status: "saved"; method: "picker" | "download"; fileName: string}
    | {status: "cancelled"}
    | {status: "error"; error: unknown}

const abortError = (): Error => {
    if (typeof DOMException !== "undefined") {
        return new DOMException("The save was cancelled.", "AbortError")
    }
    const error = new Error("The save was cancelled.")
    error.name = "AbortError"
    return error
}

const isAbortError = (error: unknown): boolean =>
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"

const getExtension = (fileName: string): string | undefined => {
    const base = fileName.split(/[\\/]/).pop() ?? fileName
    const dot = base.lastIndexOf(".")
    return dot > 0 ? base.slice(dot) : undefined
}

const pickerOptions = (
    fileName: string,
    mimeType: string
): SaveFilePickerOptions => {
    const options: SaveFilePickerOptions = {suggestedName: fileName}
    const extension = getExtension(fileName)
    if (mimeType && extension) {
        options.types = [
            {
                description: gettext("File"),
                accept: {[mimeType]: [extension]}
            }
        ]
    }
    return options
}

const waitForPromise = <T>(
    promise: Promise<T>,
    signal?: AbortSignal
): Promise<T> => {
    if (!signal) {
        return promise
    }
    return new Promise<T>((resolve, reject) => {
        const onAbort = (): void => {
            signal.removeEventListener("abort", onAbort)
            reject(abortError())
        }
        signal.addEventListener("abort", onAbort, {once: true})
        promise.then(
            value => {
                signal.removeEventListener("abort", onAbort)
                resolve(value)
            },
            error => {
                signal.removeEventListener("abort", onAbort)
                reject(error)
            }
        )
        if (signal.aborted) {
            signal.removeEventListener("abort", onAbort)
            reject(abortError())
        }
    })
}

const downloadBlob = (
    blob: Blob,
    fileName: string,
    signal?: AbortSignal
): SaveFileResult => {
    if (signal?.aborted) {
        return {status: "cancelled"}
    }
    if (
        typeof document === "undefined" ||
        !document.body ||
        typeof URL.createObjectURL !== "function"
    ) {
        return {
            status: "error",
            error: new Error("Anchor downloads are not available.")
        }
    }

    let url: string
    try {
        url = URL.createObjectURL(blob)
    } catch (error) {
        return {status: "error", error}
    }

    const anchor = document.createElement("a")
    let revoked = false
    const revoke = (): void => {
        if (!revoked) {
            URL.revokeObjectURL(url)
            revoked = true
        }
    }
    try {
        anchor.href = url
        anchor.download = fileName
        anchor.style.display = "none"
        anchor.setAttribute("aria-hidden", "true")
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        window.setTimeout(revoke, 0)
        return {status: "saved", method: "download", fileName}
    } catch (error) {
        anchor.remove()
        revoke()
        return {status: "error", error}
    }
}

/** Save a File or Blob with the native save picker when available. Cancellation
 * is returned as a result; other failures are returned rather than thrown. */
export const saveFile = async (
    data: Blob,
    options: SaveFileOptions = {}
): Promise<SaveFileResult> => {
    if (options.signal?.aborted) {
        return {status: "cancelled"}
    }
    const fileName =
        options.fileName ??
        (typeof File !== "undefined" && data instanceof File ? data.name : "")
    if (!fileName) {
        return {
            status: "error",
            error: new TypeError("A fileName is required when saving a Blob.")
        }
    }

    const mimeType = options.mimeType ?? data.type
    const blob =
        options.mimeType && options.mimeType !== data.type
            ? data.slice(0, data.size, options.mimeType)
            : data
    const picker =
        typeof window === "undefined"
            ? undefined
            : (
                  window as Window & {
                      showSaveFilePicker?: SaveFilePicker
                  }
              ).showSaveFilePicker

    if (typeof picker !== "function") {
        return downloadBlob(blob, fileName, options.signal)
    }

    const throwIfAborted = (): void => {
        if (options.signal?.aborted) {
            throw abortError()
        }
    }
    let writable: FileSystemWritableFileStream | undefined
    try {
        const handle = await waitForPromise(
            picker(pickerOptions(fileName, mimeType)),
            options.signal
        )
        throwIfAborted()
        writable = await waitForPromise(handle.createWritable(), options.signal)
        throwIfAborted()
        let writeError: unknown
        let failed = false
        try {
            await waitForPromise(writable.write(blob), options.signal)
            throwIfAborted()
        } catch (error) {
            if (isAbortError(error)) {
                throw error
            }
            failed = true
            writeError = error
        }
        let closeError: unknown
        let closeFailed = false
        try {
            await waitForPromise(writable.close(), options.signal)
        } catch (error) {
            if (isAbortError(error)) {
                throw error
            }
            closeFailed = true
            closeError = error
        }
        writable = undefined
        throwIfAborted()
        if (failed) {
            throw writeError
        }
        if (closeFailed) {
            throw closeError
        }
        return {status: "saved", method: "picker", fileName}
    } catch (error) {
        if (writable?.abort) {
            try {
                void Promise.resolve(writable.abort()).catch(() => undefined)
            } catch {
                // The stream may already be closed or aborted by the browser.
            }
        }
        return isAbortError(error)
            ? {status: "cancelled"}
            : {status: "error", error}
    }
}

/** Save a Blob under an explicit filename and preserve its supplied extension. */
export const saveBlob = (
    blob: Blob,
    options: SaveBlobOptions
): Promise<SaveFileResult> => saveFile(blob, options)
