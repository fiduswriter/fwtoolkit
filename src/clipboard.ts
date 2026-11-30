export type ClipboardCopyResult =
    | {
          ok: true
          method: "clipboard-api" | "exec-command"
          htmlCopied: boolean
      }
    | {ok: false; error: unknown}

export interface ClipboardHelperOptions {
    onSuccess?: (result: Extract<ClipboardCopyResult, {ok: true}>) => void
    onError?: (
        error: unknown,
        result: Extract<ClipboardCopyResult, {ok: false}>
    ) => void
}

const BLOCKED_ELEMENTS = new Set([
    "SCRIPT",
    "IFRAME",
    "OBJECT",
    "EMBED",
    "LINK",
    "META",
    "BASE",
    "FORM",
    "INPUT",
    "BUTTON",
    "TEXTAREA",
    "SELECT",
    "OPTION",
    "SVG",
    "MATH",
    "AUDIO",
    "VIDEO",
    "IMG",
    "PICTURE",
    "SOURCE",
    "TRACK"
])

const safeUrl = (value: string): boolean => {
    try {
        const url = new URL(value, document.baseURI)
        return ["http:", "https:", "mailto:"].includes(url.protocol)
    } catch {
        return value.startsWith("#")
    }
}

/** Parse rich clipboard HTML in an inert template and remove active content
 * before it is ever connected to the host document. */
const clipboardFragment = (html: string): DocumentFragment => {
    const template = document.createElement("template")
    template.innerHTML = html
    const elements = Array.from(template.content.querySelectorAll("*"))
    elements.forEach(element => {
        if (BLOCKED_ELEMENTS.has(element.tagName)) {
            element.remove()
            return
        }
        Array.from(element.attributes).forEach(attribute => {
            const name = attribute.name.toLowerCase()
            const urlAttribute = [
                "href",
                "src",
                "action",
                "formaction",
                "xlink:href"
            ]
            if (
                name.startsWith("on") ||
                name === "srcdoc" ||
                name === "style" ||
                name === "background" ||
                name === "srcset" ||
                (urlAttribute.includes(name) && !safeUrl(attribute.value))
            ) {
                element.removeAttribute(attribute.name)
            }
        })
    })
    return template.content
}

const legacyCopy = (text: string, html?: string): void => {
    if (typeof document.execCommand !== "function") {
        throw new Error("The legacy clipboard API is not available.")
    }
    const previousFocus = document.activeElement
    const selection = document.getSelection()
    const ranges: Range[] = []
    if (selection) {
        for (let index = 0; index < selection.rangeCount; index++) {
            ranges.push(selection.getRangeAt(index).cloneRange())
        }
    }

    const helper = document.createElement("div")
    helper.className = "fw-clipboard-helper"
    helper.setAttribute("aria-hidden", "true")
    helper.tabIndex = -1
    helper.style.cssText =
        "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;"

    try {
        if (html === undefined) {
            const textarea = document.createElement("textarea")
            textarea.readOnly = true
            textarea.value = text
            helper.appendChild(textarea)
        } else {
            helper.appendChild(clipboardFragment(html))
            if (!helper.textContent && text) {
                helper.appendChild(document.createTextNode(text))
            }
        }
        document.body.appendChild(helper)
        helper.focus({preventScroll: true})
        const range = document.createRange()
        range.selectNodeContents(helper)
        selection?.removeAllRanges()
        selection?.addRange(range)
        if (!document.execCommand("copy")) {
            throw new Error("The browser rejected the copy command.")
        }
    } finally {
        helper.remove()
        if (selection) {
            selection.removeAllRanges()
            ranges.forEach(range => {
                try {
                    selection.addRange(range)
                } catch {
                    // A host may have removed a node from the old selection.
                }
            })
        }
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
            previousFocus.focus({preventScroll: true})
        }
    }
}

/** Clipboard access with notification hooks and a DOM-based fallback. */
export class ClipboardHelper {
    private readonly options: ClipboardHelperOptions

    constructor(options: ClipboardHelperOptions = {}) {
        this.options = options
    }

    async copy(text: string, html?: string): Promise<ClipboardCopyResult> {
        let lastError: unknown
        const clipboard =
            typeof navigator === "undefined" ? undefined : navigator.clipboard
        const canUseExecCommand =
            typeof document !== "undefined" &&
            typeof document.execCommand === "function"

        if (
            html !== undefined &&
            clipboard?.write &&
            typeof ClipboardItem !== "undefined"
        ) {
            try {
                const item = new ClipboardItem({
                    "text/plain": new Blob([text], {type: "text/plain"}),
                    "text/html": new Blob([html], {type: "text/html"})
                })
                await clipboard.write([item])
                return this.succeed({
                    ok: true,
                    method: "clipboard-api",
                    htmlCopied: true
                })
            } catch (error) {
                lastError = error
            }
        }

        if (html === undefined && clipboard?.writeText) {
            try {
                await clipboard.writeText(text)
                return this.succeed({
                    ok: true,
                    method: "clipboard-api",
                    htmlCopied: false
                })
            } catch (error) {
                lastError = error
            }
        }

        if (canUseExecCommand) {
            try {
                legacyCopy(text, html)
                return this.succeed({
                    ok: true,
                    method: "exec-command",
                    htmlCopied: html !== undefined
                })
            } catch (error) {
                lastError = error
            }
        }

        // If rich HTML cannot be copied, a plain-text API still provides an
        // explicit, useful partial success instead of silently claiming HTML.
        if (html !== undefined && clipboard?.writeText) {
            try {
                await clipboard.writeText(text)
                return this.succeed({
                    ok: true,
                    method: "clipboard-api",
                    htmlCopied: false
                })
            } catch (error) {
                lastError = error
            }
        }

        const result: ClipboardCopyResult = {
            ok: false,
            error: lastError ?? new Error("No clipboard API is available.")
        }
        try {
            this.options.onError?.(result.error, result)
        } catch {
            // Notification failures must not change the copy result.
        }
        return result
    }

    private succeed(
        result: Extract<ClipboardCopyResult, {ok: true}>
    ): ClipboardCopyResult {
        try {
            this.options.onSuccess?.(result)
        } catch {
            // Notification failures must not change the copy result.
        }
        return result
    }
}
