import {escapeText} from "./basic.js"
import {Dialog} from "./dialog.js"
import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export type PromptValidationResult = string | false | null | undefined | void

export interface PromptDialogOptions {
    title?: string
    label?: string
    description?: string
    detail?: string
    value?: string
    placeholder?: string
    itemCount?: number
    submitText?: string
    cancelText?: string
    required?: boolean
    trim?: boolean
    maxLength?: number
    validate?: (value: string) => PromptValidationResult
}

export type PromptDialogResult =
    | {status: "submitted"; value: string}
    | {status: "cancelled"; reason: "cancel" | "close"}

interface PromptSession {
    promise: Promise<PromptDialogResult>
    resolve: (result: PromptDialogResult) => void
    dialog: Dialog
    controller: AbortController
}

let nextPromptId = 0

/** A small text prompt built on Dialog's rendering and focus lifecycle. */
export class PromptDialog {
    private readonly options: PromptDialogOptions
    private session: PromptSession | null = null

    constructor(options: PromptDialogOptions = {}) {
        ensureCSS(staticUrl("css/fwtoolkit/dialog_presets.css"))
        this.options = {...options}
    }

    get dialog(): Dialog | null {
        return this.session?.dialog ?? null
    }

    init(): Promise<PromptDialogResult> {
        if (this.session) {
            return this.session.promise
        }
        const id = `fw-prompt-${++nextPromptId}`
        const inputId = `${id}-input`
        const errorId = `${id}-error`
        const detailId = `${id}-detail`
        const countId = `${id}-count`
        const describedBy = [
            this.options.detail ? detailId : "",
            this.options.itemCount !== undefined ? countId : ""
        ]
            .filter(Boolean)
            .join(" ")
        const label = this.options.label ?? gettext("Value")
        const count = this.options.itemCount
        const countText =
            count === undefined
                ? ""
                : count === 1
                  ? interpolate(gettext("%s item selected"), [count])
                  : interpolate(gettext("%s items selected"), [count])
        const body = `<div class="fw-dialog-preset fw-prompt-dialog">
            ${this.options.description ? `<p class="fw-dialog-preset-description">${escapeText(this.options.description)}</p>` : ""}
            <label class="form-label" for="${inputId}">${escapeText(label)}</label>
            <input id="${inputId}" class="fw-dialog-preset-input" type="text" autocomplete="off"
                value="${escapeText(this.options.value ?? "")}"
                placeholder="${escapeText(this.options.placeholder ?? "")}"
                ${this.options.required ? "required" : ""}
                ${this.options.maxLength !== undefined ? `maxlength="${Math.max(0, Math.floor(this.options.maxLength))}"` : ""}
                aria-describedby="${describedBy}" aria-invalid="false" />
            ${this.options.detail ? `<p id="${detailId}" class="fw-dialog-preset-detail">${escapeText(this.options.detail)}</p>` : ""}
            ${count === undefined ? "" : `<p id="${countId}" class="fw-dialog-preset-count">${escapeText(countText)}</p>`}
            <p id="${errorId}" class="fw-form-field-error" hidden></p>
        </div>`
        const controller = new AbortController()
        let resolve!: (result: PromptDialogResult) => void
        const promise = new Promise<PromptDialogResult>(resolvePromise => {
            resolve = resolvePromise
        })
        const session = {} as PromptSession
        const dialog = new Dialog({
            id,
            title: escapeText(this.options.title ?? gettext("Enter value")),
            body,
            classes: "fw-dialog-preset-content fw-prompt-dialog-content",
            width: 460,
            initialFocus: `#${inputId}`,
            buttons: [
                {
                    type: "cancel",
                    text: escapeText(
                        this.options.cancelText ?? gettext("Cancel")
                    ),
                    click: () =>
                        this.finish(session, {
                            status: "cancelled",
                            reason: "cancel"
                        })
                },
                {
                    type: "ok",
                    text: escapeText(
                        this.options.submitText ?? gettext("Save")
                    ),
                    click: () => this.submit(session)
                }
            ],
            onClose: () =>
                this.finish(session, {status: "cancelled", reason: "close"})
        })
        session.promise = promise
        session.resolve = resolve
        session.dialog = dialog
        session.controller = controller
        this.session = session
        dialog.open()

        const input = dialog.dialogEl.querySelector<HTMLInputElement>(
            `#${inputId}`
        )!
        const error = dialog.dialogEl.querySelector<HTMLElement>(`#${errorId}`)!
        const clearError = () => {
            error.hidden = true
            error.textContent = ""
            input.removeAttribute("aria-invalid")
        }
        input.addEventListener("input", clearError, {signal: controller.signal})
        input.addEventListener(
            "keydown",
            event => {
                if (event.key === "Enter" && !event.isComposing) {
                    event.preventDefault()
                    this.submit(session)
                }
            },
            {signal: controller.signal}
        )
        return promise
    }

    cancel(): void {
        if (this.session) {
            this.finish(this.session, {status: "cancelled", reason: "cancel"})
        }
    }

    close(): void {
        this.session?.dialog.close()
    }

    destroy(): void {
        this.cancel()
    }

    private submit(session: PromptSession): void {
        if (this.session !== session) {
            return
        }
        const input = session.dialog.dialogEl.querySelector<HTMLInputElement>(
            ".fw-dialog-preset-input"
        )!
        const rawValue = input.value
        const value = this.options.trim === false ? rawValue : rawValue.trim()
        let validation: PromptValidationResult
        if (this.options.required && !value) {
            validation = gettext("This field is required.")
        } else if (
            this.options.maxLength !== undefined &&
            value.length > this.options.maxLength
        ) {
            validation = interpolate(
                gettext("Use no more than %s characters."),
                [this.options.maxLength]
            )
        } else if (this.options.validate) {
            try {
                validation = this.options.validate(value)
            } catch {
                validation = gettext("Please enter a valid value.")
            }
        }
        if (typeof validation === "string" && validation) {
            const error = session.dialog.dialogEl.querySelector<HTMLElement>(
                ".fw-form-field-error"
            )!
            error.textContent = validation
            error.hidden = false
            input.setAttribute("aria-invalid", "true")
            input.focus()
            return
        }
        this.finish(session, {status: "submitted", value})
    }

    private finish(session: PromptSession, result: PromptDialogResult): void {
        if (this.session !== session) {
            return
        }
        this.session = null
        session.controller.abort()
        session.resolve(result)
        session.dialog.close()
    }
}
