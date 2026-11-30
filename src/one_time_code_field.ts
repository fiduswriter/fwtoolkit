import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface OneTimeCodeFieldOptions {
    id?: string
    name?: string
    label?: string
    description?: string
    length?: number
    disabled?: boolean
    busy?: boolean
    resendAfter?: number
    onChange?: (value: string) => void
    onComplete?: (code: string) => void | Promise<void>
    onResend?: () => void | Promise<void>
}

let oneTimeCodeId = 0

/** A single numeric input for one-time codes. Completed codes are cleared from
 * the DOM immediately and are never retained by the component. */
export class OneTimeCodeField {
    readonly element: HTMLDivElement
    readonly input: HTMLInputElement

    private readonly options: OneTimeCodeFieldOptions
    private readonly length: number
    private readonly descriptionId: string
    private readonly errorId: string
    private readonly description: HTMLParagraphElement
    private readonly error: HTMLParagraphElement
    private readonly resendSlot: HTMLSpanElement
    private readonly resendButton: HTMLButtonElement
    private disabled: boolean
    private busy: boolean
    private readonly resendAfter: number
    private resendRemaining: number
    private resendTimer: number | undefined
    private destroyed = false

    private readonly handleInput = (): void => {
        if (this.destroyed || this.disabled || this.busy) {
            return
        }
        const value = this.sanitize(this.input.value)
        this.input.value = value
        this.setError("")
        this.options.onChange?.(value)
        if (value.length === this.length) {
            this.complete(value)
        }
    }

    private readonly handlePaste = (event: ClipboardEvent): void => {
        if (this.destroyed || this.disabled || this.busy) {
            return
        }
        const pasted = event.clipboardData?.getData("text") ?? ""
        const digits = pasted.replace(/\D/g, "")
        if (!digits) {
            return
        }
        event.preventDefault()
        const start = this.input.selectionStart ?? this.input.value.length
        const end = this.input.selectionEnd ?? start
        const combined =
            this.input.value.slice(0, start) +
            digits +
            this.input.value.slice(end)
        const value = this.sanitize(combined)
        this.input.value = value
        const caret = Math.min(start + digits.length, value.length)
        this.input.setSelectionRange(caret, caret)
        this.setError("")
        this.options.onChange?.(value)
        if (value.length === this.length) {
            this.complete(value)
        }
    }

    private readonly handleKeydown = (event: KeyboardEvent): void => {
        if (
            this.destroyed ||
            this.disabled ||
            this.busy ||
            event.isComposing ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey
        ) {
            return
        }
        if (event.key === "Enter") {
            event.preventDefault()
            const value = this.sanitize(this.input.value)
            if (value.length === this.length) {
                this.complete(value)
            }
            return
        }
        const navigation = [
            "Tab",
            "Backspace",
            "Delete",
            "ArrowLeft",
            "ArrowRight",
            "Home",
            "End",
            "Escape"
        ]
        if (event.key.length === 1 && !/^\d$/.test(event.key)) {
            event.preventDefault()
        } else if (!navigation.includes(event.key) && event.key.length > 1) {
            // Keys such as F1-F12 and platform menu keys retain native behavior.
            return
        }
    }

    private readonly handleResend = (): void => {
        if (
            !this.options.onResend ||
            this.destroyed ||
            this.disabled ||
            this.busy ||
            this.resendRemaining > 0
        ) {
            return
        }
        this.clear()
        this.setBusy(true)
        void Promise.resolve()
            .then(() => this.options.onResend?.())
            .catch(() => {
                this.setError(gettext("Could not resend the code."))
            })
            .finally(() => {
                if (!this.destroyed) {
                    this.setBusy(false)
                    this.startResendCountdown()
                }
            })
    }

    constructor(options: OneTimeCodeFieldOptions = {}) {
        this.options = options
        this.length = options.length ?? 6
        if (!Number.isInteger(this.length) || this.length < 1) {
            throw new RangeError(
                "One-time code length must be a positive integer."
            )
        }
        const resendAfter = options.resendAfter ?? 0
        if (!Number.isFinite(resendAfter) || resendAfter < 0) {
            throw new RangeError("resendAfter must be a non-negative number.")
        }
        this.resendRemaining = resendAfter
        this.resendAfter = resendAfter
        this.disabled = options.disabled ?? false
        this.busy = options.busy ?? false
        const id = options.id ?? `fw-one-time-code-${++oneTimeCodeId}`
        this.descriptionId = `${id}-description`
        this.errorId = `${id}-error`

        ensureCSS(staticUrl("css/fwtoolkit/one_time_code_field.css"))

        this.element = document.createElement("div")
        this.element.className = "fw-one-time-code-field"
        this.element.setAttribute("aria-busy", String(this.busy))

        const label = document.createElement("label")
        label.className = "fw-one-time-code-label"
        label.htmlFor = id
        label.textContent = options.label ?? gettext("One-time code")

        const controls = document.createElement("div")
        controls.className = "fw-one-time-code-controls"
        this.input = document.createElement("input")
        this.input.className = "fw-one-time-code-input"
        this.input.type = "text"
        this.input.id = id
        this.input.name = options.name ?? ""
        this.input.inputMode = "numeric"
        this.input.autocomplete = "one-time-code"
        this.input.setAttribute("pattern", "[0-9]*")
        this.input.maxLength = this.length
        this.input.spellcheck = false
        this.input.setAttribute("autocorrect", "off")
        this.input.setAttribute("capitalize", "off")
        this.input.setAttribute(
            "aria-describedby",
            `${this.descriptionId} ${this.errorId}`
        )
        this.input.disabled = this.disabled || this.busy

        this.resendSlot = document.createElement("span")
        this.resendSlot.className = "fw-one-time-code-resend"
        this.resendButton = document.createElement("button")
        this.resendButton.type = "button"
        this.resendButton.className =
            "fw-button fw-light fw-one-time-code-resend-button"
        this.resendButton.addEventListener("click", this.handleResend)
        this.resendSlot.appendChild(this.resendButton)
        this.resendSlot.hidden = !options.onResend
        controls.append(this.input, this.resendSlot)

        this.description = document.createElement("p")
        this.description.id = this.descriptionId
        this.description.className = "fw-one-time-code-description"
        this.description.textContent =
            options.description ??
            interpolate(gettext("Enter the %s-digit code."), [this.length])
        this.description.hidden = !this.description.textContent

        this.error = document.createElement("p")
        this.error.id = this.errorId
        this.error.className = "fw-one-time-code-error"
        this.error.setAttribute("aria-live", "polite")
        this.error.hidden = true

        this.element.append(label, controls, this.description, this.error)
        this.input.addEventListener("input", this.handleInput)
        this.input.addEventListener("paste", this.handlePaste)
        this.input.addEventListener("keydown", this.handleKeydown)
        this.updateResendButton()
        this.updateState()
        if (this.resendRemaining > 0) {
            this.startResendCountdown()
        }
    }

    private sanitize(value: string): string {
        return value.replace(/\D/g, "").slice(0, this.length)
    }

    private complete(code: string): void {
        if (this.destroyed) {
            return
        }
        // Do not keep a completed code in component state, the DOM, storage,
        // console output, or error messages. The callback receives this one
        // ephemeral string and the field is cleared synchronously.
        this.input.value = ""
        this.input.setSelectionRange(0, 0)
        if (!this.options.onComplete) {
            return
        }
        this.setBusy(true)
        void Promise.resolve()
            .then(() => this.options.onComplete?.(code))
            .catch(() => {
                this.setError(gettext("The code could not be verified."))
            })
            .finally(() => {
                if (!this.destroyed) {
                    this.input.value = ""
                    this.setBusy(false)
                }
            })
    }

    private startResendCountdown(): void {
        if (this.resendTimer !== undefined || !this.options.onResend) {
            return
        }
        this.resendRemaining = this.resendAfter
        this.updateResendButton()
        if (this.resendRemaining === 0) {
            return
        }
        this.resendTimer = window.setInterval(() => {
            this.resendRemaining = Math.max(0, this.resendRemaining - 1)
            this.updateResendButton()
            if (this.resendRemaining === 0 && this.resendTimer !== undefined) {
                window.clearInterval(this.resendTimer)
                this.resendTimer = undefined
            }
        }, 1000)
    }

    private updateResendButton(): void {
        this.resendButton.textContent =
            this.resendRemaining > 0
                ? interpolate(gettext("Resend in %s seconds"), [
                      this.resendRemaining
                  ])
                : gettext("Resend code")
        this.resendButton.disabled =
            this.destroyed ||
            this.disabled ||
            this.busy ||
            this.resendRemaining > 0
    }

    private updateState(): void {
        if (this.destroyed) {
            return
        }
        const inactive = this.disabled || this.busy
        this.element.classList.toggle("fw-disabled", this.disabled)
        this.element.classList.toggle("fw-busy", this.busy)
        this.element.setAttribute("aria-busy", String(this.busy))
        this.input.disabled = inactive
        this.updateResendButton()
    }

    get value(): string {
        return this.destroyed ? "" : this.input.value
    }

    clear(): void {
        if (!this.destroyed) {
            this.input.value = ""
            this.setSelectionRange(0, 0)
            this.setError("")
        }
    }

    setDisabled(disabled: boolean): void {
        this.disabled = disabled
        this.updateState()
    }

    setBusy(busy: boolean): void {
        this.busy = busy
        this.updateState()
    }

    setError(message: string): void {
        if (this.destroyed) {
            return
        }
        this.error.textContent = message
        this.error.hidden = !message
        this.element.classList.toggle("fw-invalid", Boolean(message))
        if (message) {
            this.input.setAttribute("aria-invalid", "true")
            this.input.setAttribute("aria-errormessage", this.errorId)
        } else {
            this.input.removeAttribute("aria-invalid")
            this.input.removeAttribute("aria-errormessage")
        }
    }

    private setSelectionRange(start: number, end: number): void {
        try {
            this.input.setSelectionRange(start, end)
        } catch {
            // Input types without selection support still retain the value.
        }
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        if (this.resendTimer !== undefined) {
            window.clearInterval(this.resendTimer)
            this.resendTimer = undefined
        }
        this.input.removeEventListener("input", this.handleInput)
        this.input.removeEventListener("paste", this.handlePaste)
        this.input.removeEventListener("keydown", this.handleKeydown)
        this.resendButton.removeEventListener("click", this.handleResend)
        this.input.value = ""
        this.element.remove()
    }
}
