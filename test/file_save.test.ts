import {jest} from "@jest/globals"
import {
    saveBlob,
    saveFile,
    SaveFileHandle,
    SaveFilePickerOptions,
    FileSystemWritableFileStream
} from "../src/file/save.js"
import {waitFor} from "./helpers.js"

const originalPicker = Object.getOwnPropertyDescriptor(
    window,
    "showSaveFilePicker"
)
const originalCreateURL = Object.getOwnPropertyDescriptor(
    URL,
    "createObjectURL"
)
const originalRevokeURL = Object.getOwnPropertyDescriptor(
    URL,
    "revokeObjectURL"
)

const setPicker = (
    picker?: (options?: SaveFilePickerOptions) => Promise<SaveFileHandle>
): void => {
    if (picker) {
        Object.defineProperty(window, "showSaveFilePicker", {
            configurable: true,
            value: picker
        })
    } else {
        delete (window as Window & {showSaveFilePicker?: unknown})
            .showSaveFilePicker
    }
}

const writable = (): {
    stream: FileSystemWritableFileStream
    write: jest.Mock
    close: jest.Mock
    abort: jest.Mock
} => {
    const write = jest
        .fn<(_data: Blob) => Promise<void>>()
        .mockResolvedValue(undefined)
    const close = jest.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const abort = jest.fn<() => Promise<void>>().mockResolvedValue(undefined)
    return {stream: {write, close, abort}, write, close, abort}
}

describe("file saving", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        setPicker()
        jest.restoreAllMocks()
    })

    afterEach(() => {
        jest.useRealTimers()
        setPicker()
        if (originalPicker) {
            Object.defineProperty(window, "showSaveFilePicker", originalPicker)
        }
        if (originalCreateURL) {
            Object.defineProperty(URL, "createObjectURL", originalCreateURL)
        } else {
            delete (URL as unknown as Record<string, unknown>).createObjectURL
        }
        if (originalRevokeURL) {
            Object.defineProperty(URL, "revokeObjectURL", originalRevokeURL)
        } else {
            delete (URL as unknown as Record<string, unknown>).revokeObjectURL
        }
    })

    test("prefers showSaveFilePicker and preserves File name, MIME and extension", async () => {
        const {stream, write, close} = writable()
        const createWritable = jest.fn(async () => stream)
        const picker = jest.fn(async () => ({createWritable}))
        setPicker(picker)
        const file = new File(["fidus"], "my manuscript.fidus", {
            type: "application/vnd.fiduswriter+zip"
        })

        await expect(saveFile(file)).resolves.toEqual({
            status: "saved",
            method: "picker",
            fileName: "my manuscript.fidus"
        })
        expect(picker).toHaveBeenCalledWith({
            suggestedName: "my manuscript.fidus",
            types: [
                {
                    description: "File",
                    accept: {"application/vnd.fiduswriter+zip": [".fidus"]}
                }
            ]
        })
        expect(write).toHaveBeenCalledWith(file)
        expect(close).toHaveBeenCalledTimes(1)
    })

    test("saveBlob keeps an explicit extension and supplied MIME type", async () => {
        const {stream, write} = writable()
        const picker = jest.fn(async (_options?: SaveFilePickerOptions) => ({
            createWritable: async () => stream
        }))
        setPicker(picker)
        const blob = new Blob(["book"], {
            type: "application/vnd.fiduswriter.book+zip"
        })
        const result = await saveBlob(blob, {fileName: "volume.fidusbook"})

        expect(result).toEqual({
            status: "saved",
            method: "picker",
            fileName: "volume.fidusbook"
        })
        expect(picker).toHaveBeenCalledWith({
            suggestedName: "volume.fidusbook",
            types: [
                {
                    description: "File",
                    accept: {
                        "application/vnd.fiduswriter.book+zip": [".fidusbook"]
                    }
                }
            ]
        })
        const written = write.mock.calls[0]?.[0] as Blob
        expect(written.type).toBe("application/vnd.fiduswriter.book+zip")
        expect(written.size).toBe(blob.size)
    })

    test("an explicit MIME override preserves bytes and sets the requested type", async () => {
        const {stream, write} = writable()
        setPicker(async () => ({createWritable: async () => stream}))
        await saveBlob(new Blob(["plain"]), {
            fileName: "data.custom",
            mimeType: "application/x-custom"
        })
        const written = write.mock.calls[0]?.[0] as Blob
        expect(written.type).toBe("application/x-custom")
        expect(written.size).toBe(5)
        expect(
            (await saveBlob(new Blob(["plain"]), {fileName: "no-extension"}))
                .status
        ).toBe("saved")
    })

    test("picker cancellation is a normal result and never starts a download", async () => {
        setPicker(async () => {
            throw new DOMException("User cancelled", "AbortError")
        })
        const createURL = jest.fn()
        Object.defineProperty(URL, "createObjectURL", {
            configurable: true,
            value: createURL
        })
        await expect(
            saveFile(new File(["x"], "cancelled.txt"))
        ).resolves.toEqual({
            status: "cancelled"
        })
        expect(createURL).not.toHaveBeenCalled()
    })

    test("recognizes AbortError-like cancellation from non-DOM pickers", async () => {
        setPicker(async () => {
            throw {name: "AbortError"}
        })
        await expect(
            saveBlob(new Blob(["x"]), {fileName: "cancel.txt"})
        ).resolves.toEqual({
            status: "cancelled"
        })
    })

    test("non-cancellation picker errors are returned rather than thrown", async () => {
        const error = new DOMException("Picker blocked", "SecurityError")
        setPicker(async () => {
            throw error
        })
        await expect(
            saveBlob(new Blob(["x"]), {fileName: "blocked.txt"})
        ).resolves.toEqual({
            status: "error",
            error
        })
    })

    test("closes the writable even when writing fails", async () => {
        const error = new Error("disk full")
        const {stream, close} = writable()
        stream.write = jest.fn(async () => {
            throw error
        })
        setPicker(async () => ({createWritable: async () => stream}))
        await expect(
            saveBlob(new Blob(["x"]), {fileName: "disk.txt"})
        ).resolves.toEqual({
            status: "error",
            error
        })
        expect(close).toHaveBeenCalledTimes(1)
    })

    test("falls back to an anchor download with exact filename and object URL", async () => {
        jest.useFakeTimers()
        const createURL = jest.fn(() => "blob:https://example.test/file")
        const revokeURL = jest.fn()
        Object.defineProperty(URL, "createObjectURL", {
            configurable: true,
            value: createURL
        })
        Object.defineProperty(URL, "revokeObjectURL", {
            configurable: true,
            value: revokeURL
        })
        const anchors: HTMLAnchorElement[] = []
        jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
            function (this: HTMLAnchorElement) {
                anchors.push(this)
            }
        )
        const blob = new Blob(["fallback"], {type: "text/plain"})

        await expect(
            saveBlob(blob, {fileName: "report.final.txt"})
        ).resolves.toEqual({
            status: "saved",
            method: "download",
            fileName: "report.final.txt"
        })
        expect(createURL).toHaveBeenCalledWith(blob)
        expect(anchors[0]?.href).toBe("blob:https://example.test/file")
        expect(anchors[0]?.download).toBe("report.final.txt")
        expect(anchors[0]?.isConnected).toBe(false)
        jest.runOnlyPendingTimers()
        expect(revokeURL).toHaveBeenCalledWith("blob:https://example.test/file")
    })

    test("fallback failures clean up the anchor and revoke the object URL", async () => {
        const createURL = jest.fn(() => "blob:https://example.test/file")
        const revokeURL = jest.fn()
        Object.defineProperty(URL, "createObjectURL", {
            configurable: true,
            value: createURL
        })
        Object.defineProperty(URL, "revokeObjectURL", {
            configurable: true,
            value: revokeURL
        })
        const error = new Error("click blocked")
        jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
            () => {
                throw error
            }
        )
        await expect(
            saveBlob(new Blob(["x"]), {fileName: "blocked.txt"})
        ).resolves.toEqual({
            status: "error",
            error
        })
        expect(document.body.querySelector("a")).toBeNull()
        expect(revokeURL).toHaveBeenCalledTimes(1)
    })

    test("requires a filename for a plain Blob and reports unavailable downloads", async () => {
        await expect(saveFile(new Blob(["x"]))).resolves.toMatchObject({
            status: "error",
            error: expect.any(TypeError)
        })
        delete (URL as unknown as Record<string, unknown>).createObjectURL
        await expect(
            saveBlob(new Blob(["x"]), {fileName: "file.txt"})
        ).resolves.toMatchObject({status: "error"})
    })

    test("an already-aborted signal cancels before opening a picker", async () => {
        const picker = jest.fn(async () => ({
            createWritable: async () => writable().stream
        }))
        setPicker(picker)
        const controller = new AbortController()
        controller.abort()
        await expect(
            saveBlob(new Blob(["x"]), {
                fileName: "aborted.txt",
                signal: controller.signal
            })
        ).resolves.toEqual({status: "cancelled"})
        expect(picker).not.toHaveBeenCalled()
    })

    test("aborting while writable creation is pending prevents writing", async () => {
        const {stream, write} = writable()
        let resolveWritable: (
            value: FileSystemWritableFileStream
        ) => void = () => {}
        const createWritable = jest.fn(
            () =>
                new Promise<FileSystemWritableFileStream>(resolve => {
                    resolveWritable = resolve
                })
        )
        setPicker(async () => ({createWritable}))
        const controller = new AbortController()
        const result = saveBlob(new Blob(["x"]), {
            fileName: "creating.txt",
            signal: controller.signal
        })
        await waitFor(() => expect(createWritable).toHaveBeenCalledTimes(1))
        controller.abort()
        await expect(result).resolves.toEqual({status: "cancelled"})
        resolveWritable(stream)
        await Promise.resolve()
        expect(write).not.toHaveBeenCalled()
    })

    test("aborting a pending write cancels and aborts the writable", async () => {
        const {stream, close, abort} = writable()
        let resolveWrite: () => void = () => {}
        const write = jest.fn(
            () =>
                new Promise<void>(resolve => {
                    resolveWrite = resolve
                })
        )
        stream.write = write
        setPicker(async () => ({createWritable: async () => stream}))
        const controller = new AbortController()
        const result = saveBlob(new Blob(["x"]), {
            fileName: "writing.txt",
            signal: controller.signal
        })
        await waitFor(() => expect(write).toHaveBeenCalledTimes(1))
        controller.abort()
        await expect(result).resolves.toEqual({status: "cancelled"})
        expect(abort).toHaveBeenCalledTimes(1)
        resolveWrite()
        await Promise.resolve()
        expect(close).not.toHaveBeenCalled()
    })

    test("aborting a pending close cancels and aborts the writable", async () => {
        const {stream, abort} = writable()
        let resolveClose: () => void = () => {}
        const close = jest.fn(
            () =>
                new Promise<void>(resolve => {
                    resolveClose = resolve
                })
        )
        stream.close = close
        setPicker(async () => ({createWritable: async () => stream}))
        const controller = new AbortController()
        const result = saveBlob(new Blob(["x"]), {
            fileName: "closing.txt",
            signal: controller.signal
        })
        await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
        controller.abort()
        await expect(result).resolves.toEqual({status: "cancelled"})
        expect(abort).toHaveBeenCalledTimes(1)
        resolveClose()
        await Promise.resolve()
    })

    test("aborting while the picker is pending cancels and cleans the abort listener", async () => {
        let resolvePicker: (handle: SaveFileHandle) => void = () => {}
        const createWritable = jest.fn(async () => writable().stream)
        setPicker(
            () =>
                new Promise<SaveFileHandle>(resolve => {
                    resolvePicker = resolve
                })
        )
        const controller = new AbortController()
        const removeListener = jest.spyOn(
            controller.signal,
            "removeEventListener"
        )
        const result = saveBlob(new Blob(["x"]), {
            fileName: "pending.txt",
            signal: controller.signal
        })
        controller.abort()
        await expect(result).resolves.toEqual({status: "cancelled"})
        expect(removeListener).toHaveBeenCalledWith(
            "abort",
            expect.any(Function)
        )
        resolvePicker({createWritable})
        await Promise.resolve()
        expect(createWritable).not.toHaveBeenCalled()
    })
})
