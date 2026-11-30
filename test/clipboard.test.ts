import {jest} from "@jest/globals"
import {ClipboardHelper} from "../src/clipboard.js"

const originalClipboard = Object.getOwnPropertyDescriptor(
    navigator,
    "clipboard"
)
const originalClipboardItem = Object.getOwnPropertyDescriptor(
    globalThis,
    "ClipboardItem"
)
const originalExecCommand = Object.getOwnPropertyDescriptor(
    document,
    "execCommand"
)

const setClipboard = (value: unknown): void => {
    Object.defineProperty(navigator, "clipboard", {configurable: true, value})
}

const setExecCommand = (command: (name: string) => boolean): void => {
    Object.defineProperty(document, "execCommand", {
        configurable: true,
        value: command
    })
}

class FakeClipboardItem {
    readonly data: Record<string, Blob>

    constructor(data: Record<string, Blob>) {
        this.data = data
    }
}

describe("ClipboardHelper", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        setClipboard(undefined)
        setExecCommand(() => false)
        jest.restoreAllMocks()
    })

    afterEach(() => {
        setClipboard(undefined)
        setExecCommand(() => false)
        if (originalClipboard) {
            Object.defineProperty(navigator, "clipboard", originalClipboard)
        } else {
            delete (navigator as Navigator & {clipboard?: unknown}).clipboard
        }
        if (originalClipboardItem) {
            Object.defineProperty(
                globalThis,
                "ClipboardItem",
                originalClipboardItem
            )
        } else {
            delete (globalThis as {ClipboardItem?: unknown}).ClipboardItem
        }
        if (originalExecCommand) {
            Object.defineProperty(document, "execCommand", originalExecCommand)
        } else {
            delete (document as Document & {execCommand?: unknown}).execCommand
        }
    })

    test("copies plain text through the async clipboard and notifies success", async () => {
        const writeText = jest.fn(async (_text: string) => undefined)
        setClipboard({writeText})
        const onSuccess = jest.fn()
        const helper = new ClipboardHelper({onSuccess})

        await expect(helper.copy("Hello <world>")).resolves.toEqual({
            ok: true,
            method: "clipboard-api",
            htmlCopied: false
        })
        expect(writeText).toHaveBeenCalledWith("Hello <world>")
        expect(onSuccess).toHaveBeenCalledWith({
            ok: true,
            method: "clipboard-api",
            htmlCopied: false
        })
        expect(document.querySelector(".fw-clipboard-helper")).toBeNull()
    })

    test("copies text and HTML together with ClipboardItem", async () => {
        Object.defineProperty(globalThis, "ClipboardItem", {
            configurable: true,
            value: FakeClipboardItem
        })
        const write = jest.fn(async (_items: FakeClipboardItem[]) => undefined)
        setClipboard({write})
        const html = "<strong>Hello</strong>"
        const result = await new ClipboardHelper().copy("Hello", html)

        expect(result).toEqual({
            ok: true,
            method: "clipboard-api",
            htmlCopied: true
        })
        const item = write.mock.calls[0]?.[0]?.[0]
        expect(item?.data["text/plain"].type).toBe("text/plain")
        expect(item?.data["text/html"].type).toBe("text/html")
        expect(item?.data["text/html"].size).toBe(html.length)
    })

    test("falls back to a textarea when clipboard APIs are unavailable", async () => {
        let copiedText = ""
        setExecCommand(command => {
            expect(command).toBe("copy")
            copiedText = (
                document.querySelector(
                    ".fw-clipboard-helper textarea"
                ) as HTMLTextAreaElement
            ).value
            return true
        })
        const result = await new ClipboardHelper().copy(
            "<img src=x onerror=alert(1)>"
        )
        expect(result).toEqual({
            ok: true,
            method: "exec-command",
            htmlCopied: false
        })
        expect(copiedText).toBe("<img src=x onerror=alert(1)>")
        expect(document.querySelector(".fw-clipboard-helper img")).toBeNull()
        expect(document.querySelector(".fw-clipboard-helper")).toBeNull()
    })

    test("rich fallback sanitizes active markup before connecting it", async () => {
        const button = document.createElement("button")
        button.textContent = "Focus me"
        document.body.appendChild(button)
        button.focus()
        setExecCommand(() => {
            const helper = document.querySelector(
                ".fw-clipboard-helper"
            ) as HTMLElement
            expect(helper.textContent).toContain("Hello")
            expect(helper.textContent).toContain("link")
            expect(helper.querySelector("script")).toBeNull()
            expect(helper.querySelector("p")?.hasAttribute("onclick")).toBe(
                false
            )
            const image = helper.querySelector("img")
            expect(image).toBeNull()
            expect(helper.querySelector("picture")).toBeNull()
            expect(helper.querySelector("source")).toBeNull()
            expect(
                helper.querySelector("table")?.hasAttribute("background")
            ).toBe(false)
            expect(helper.querySelector("a")?.getAttribute("href")).toBe(
                "https://example.test"
            )
            return true
        })

        const result = await new ClipboardHelper().copy(
            "Hello link",
            '<p onclick="alert(1)">Hello <img src="javascript:alert(1)" onerror="alert(1)"><img src="https://attacker.test/pixel"><picture><source srcset="https://attacker.test/track"><img src="https://attacker.test/image"></picture><table background="https://attacker.test/background"><tr><td>cell</td></tr></table><script>alert(1)</script><a href="https://example.test">link</a></p>'
        )
        expect(result).toEqual({
            ok: true,
            method: "exec-command",
            htmlCopied: true
        })
        expect(document.activeElement).toBe(button)
        expect(document.querySelector(".fw-clipboard-helper")).toBeNull()
    })

    test("falls back after clipboard permission rejection", async () => {
        setClipboard({
            writeText: jest.fn(async () => {
                throw new DOMException("Denied", "NotAllowedError")
            })
        })
        setExecCommand(() => true)
        await expect(new ClipboardHelper().copy("fallback")).resolves.toEqual({
            ok: true,
            method: "exec-command",
            htmlCopied: false
        })
    })

    test("rich ClipboardItem failure also falls back to the DOM selection", async () => {
        Object.defineProperty(globalThis, "ClipboardItem", {
            configurable: true,
            value: FakeClipboardItem
        })
        setClipboard({
            write: jest.fn(async () => {
                throw new Error("rich write rejected")
            })
        })
        setExecCommand(() => true)
        await expect(
            new ClipboardHelper().copy("Bold", "<b>Bold</b>")
        ).resolves.toEqual({
            ok: true,
            method: "exec-command",
            htmlCopied: true
        })
    })

    test("reports explicit partial success when only plain text can be copied", async () => {
        const writeText = jest.fn(async (_text: string) => undefined)
        setClipboard({writeText})
        delete (document as Document & {execCommand?: unknown}).execCommand
        await expect(
            new ClipboardHelper().copy("Plain", "<b>Plain</b>")
        ).resolves.toEqual({
            ok: true,
            method: "clipboard-api",
            htmlCopied: false
        })
        expect(writeText).toHaveBeenCalledWith("Plain")
    })

    test("returns failure and invokes onError when every path fails", async () => {
        const error = new Error("copy rejected")
        setClipboard({
            writeText: jest.fn(async () => {
                throw error
            })
        })
        setExecCommand(() => false)
        const onError = jest.fn()
        const result = await new ClipboardHelper({onError}).copy("text")
        expect(result.ok).toBe(false)
        expect(onError).toHaveBeenCalledWith(expect.any(Error), result)
        expect(document.querySelector(".fw-clipboard-helper")).toBeNull()
    })

    test("cleans up the helper and restores focus when execCommand throws", async () => {
        const input = document.createElement("input")
        document.body.appendChild(input)
        input.focus()
        const error = new Error("command crashed")
        setExecCommand(() => {
            throw error
        })
        const result = await new ClipboardHelper().copy("text")
        expect(result).toEqual({ok: false, error})
        expect(document.activeElement).toBe(input)
        expect(document.querySelector(".fw-clipboard-helper")).toBeNull()
    })

    test("notification exceptions do not alter explicit copy results", async () => {
        setClipboard({writeText: jest.fn(async () => undefined)})
        const helper = new ClipboardHelper({
            onSuccess: () => {
                throw new Error("notification failed")
            }
        })
        await expect(helper.copy("text")).resolves.toMatchObject({ok: true})
    })

    test("repeated copies do not accumulate fallback DOM", async () => {
        setExecCommand(() => true)
        const helper = new ClipboardHelper()
        await helper.copy("one")
        await helper.copy("two")
        expect(document.querySelectorAll(".fw-clipboard-helper").length).toBe(0)
    })
})
