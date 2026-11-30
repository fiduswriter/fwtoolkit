import {escapeText} from "./basic.js"
import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface TokenInputToken {
    id: string
    label: string
}

export interface TokenInputChange {
    type: "add" | "remove" | "clear"
    added?: TokenInputToken[]
    removed?: TokenInputToken
}

export type TokenInputErrorCode = "duplicate" | "invalid-token" | "max-tokens"

export interface TokenInputError {
    code: TokenInputErrorCode
    message: string
    labels?: string[]
}

export interface TokenInputOptions {
    dom: HTMLElement
    value?: readonly TokenInputToken[]
    label?: string
    placeholder?: string
    hint?: string
    separators?: string | readonly string[] | RegExp
    maxTokens?: number
    disabled?: boolean
    busy?: boolean
    /** The host creates every stable token ID and accepts the resulting state. */
    createToken: (label: string) => TokenInputToken
    onChange?: (value: TokenInputToken[], change: TokenInputChange) => void
    onError?: (error: TokenInputError) => void
}

let tokenInputIdCounter = 0

const copyToken = (token: TokenInputToken): TokenInputToken => ({
    id: token.id,
    label: token.label
})

const normalizedLabel = (label: string): string =>
    label.trim().normalize("NFC").toLocaleLowerCase()

export class TokenInput {
    readonly element: HTMLElement

    private readonly id: string
    private readonly options: TokenInputOptions
    private readonly listenerController = new AbortController()
    private readonly tokenList: HTMLElement
    private readonly input: HTMLInputElement
    private readonly errorElement: HTMLElement
    private readonly statusElement: HTMLElement
    private readonly separatorPattern: RegExp | null
    private tokens: TokenInputToken[]
    private readonly maxTokens: number
    private disabled: boolean
    private busy: boolean
    private destroyed = false

    constructor(options: TokenInputOptions) {
        ensureCSS(staticUrl("css/fwtoolkit/token_input.css"))
        this.options = options
        this.id = `fw-token-input-${++tokenInputIdCounter}`
        this.tokens = (options.value ?? []).map(copyToken)
        this.disabled = !!options.disabled
        this.busy = !!options.busy
        this.maxTokens =
            options.maxTokens === undefined ||
            !Number.isFinite(options.maxTokens)
                ? Number.POSITIVE_INFINITY
                : Math.max(0, Math.floor(options.maxTokens))
        this.separatorPattern = this.createSeparatorPattern(options.separators)

        const label = options.label || gettext("Tokens")
        const placeholder = options.placeholder || gettext("Add a token")
        const hint =
            options.hint ||
            gettext("Press Enter to add a token. Paste a list to add several.")
        this.element = document.createElement("section")
        this.element.className = "fw-token-input"
        this.element.setAttribute("aria-labelledby", `${this.id}-label`)
        this.element.innerHTML = `
            <label id="${this.id}-label" class="fw-token-input-label" for="${this.id}-input">${escapeText(label)}</label>
            <div class="fw-token-input-control">
                <div id="${this.id}-tokens" class="fw-token-input-list" role="list" aria-labelledby="${this.id}-label"></div>
                <input id="${this.id}-input" class="fw-token-input-input" type="text" autocomplete="off" spellcheck="false" placeholder="${escapeText(placeholder)}" aria-describedby="${this.id}-hint ${this.id}-error" />
            </div>
            <p id="${this.id}-hint" class="fw-token-input-hint">${escapeText(hint)}</p>
            <p id="${this.id}-error" class="fw-token-input-error" role="alert" hidden></p>
            <p class="fw-token-input-visually-hidden" role="status" aria-live="polite" aria-atomic="true"></p>
        `
        options.dom.replaceChildren(this.element)
        this.tokenList = this.element.querySelector<HTMLElement>(
            ".fw-token-input-list"
        )!
        this.input = this.element.querySelector<HTMLInputElement>(
            ".fw-token-input-input"
        )!
        this.errorElement = this.element.querySelector<HTMLElement>(
            ".fw-token-input-error"
        )!
        this.statusElement =
            this.element.querySelector<HTMLElement>('[role="status"]')!

        const signal = this.listenerController.signal
        this.element.addEventListener(
            "click",
            event => {
                const button = (
                    event.target as Element
                ).closest<HTMLButtonElement>("[data-token-remove]")
                if (button && this.element.contains(button)) {
                    this.removeToken(Number(button.dataset.tokenIndex))
                }
            },
            {signal}
        )
        this.element.addEventListener(
            "keydown",
            event => {
                if (
                    event.target !== this.input ||
                    event.isComposing ||
                    this.destroyed ||
                    this.disabled ||
                    this.busy
                ) {
                    return
                }
                if (event.key === "Enter") {
                    event.preventDefault()
                    this.addLabels([this.input.value], false)
                } else if (this.isSeparatorKey(event.key)) {
                    event.preventDefault()
                    this.addLabels([this.input.value], false)
                } else if (
                    event.key === "Backspace" &&
                    this.input.value === ""
                ) {
                    event.preventDefault()
                    if (this.tokens.length > 0) {
                        this.removeToken(this.tokens.length - 1)
                    }
                }
            },
            {signal}
        )
        this.element.addEventListener(
            "paste",
            event => {
                if (event.target !== this.input) {
                    return
                }
                const text = event.clipboardData?.getData("text/plain") ?? ""
                if (!text || this.destroyed || this.disabled || this.busy) {
                    return
                }
                event.preventDefault()
                if (!this.addLabels([text], true)) {
                    this.input.value = text
                }
            },
            {signal}
        )
        this.input.addEventListener("input", () => this.clearError(), {signal})

        this.renderTokens()
        this.updateControls()
    }

    getValue(): TokenInputToken[] {
        return this.tokens.map(copyToken)
    }

    setValue(value: readonly TokenInputToken[]): void {
        if (this.destroyed) {
            return
        }
        this.tokens = value.map(copyToken)
        this.clearError()
        this.renderTokens()
    }

    clear(): void {
        if (this.destroyed) {
            return
        }
        const hadTokens = this.tokens.length > 0
        this.tokens = []
        this.input.value = ""
        this.clearError()
        this.renderTokens()
        if (hadTokens) {
            this.options.onChange?.([], {type: "clear"})
        }
    }

    setDisabled(disabled: boolean): void {
        if (this.destroyed) {
            return
        }
        this.disabled = disabled
        this.updateControls()
    }

    setBusy(busy: boolean): void {
        if (this.destroyed) {
            return
        }
        this.busy = busy
        this.updateControls()
    }

    focus(): void {
        if (!this.destroyed && !this.disabled) {
            this.input.focus()
        }
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.listenerController.abort()
        this.tokens = []
        this.element.remove()
    }

    private createSeparatorPattern(
        separators: TokenInputOptions["separators"]
    ): RegExp | null {
        if (separators instanceof RegExp) {
            return new RegExp(separators.source, separators.flags)
        }
        const values =
            separators === undefined
                ? [",", ";", "\n"]
                : typeof separators === "string"
                  ? [separators]
                  : separators
        const escaped = values
            .filter(separator => separator.length > 0)
            .sort((left, right) => right.length - left.length)
            .map(separator => separator.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        return escaped.length > 0 ? new RegExp(escaped.join("|")) : null
    }

    private isSeparatorKey(key: string): boolean {
        if (!this.separatorPattern) {
            return false
        }
        this.separatorPattern.lastIndex = 0
        return this.separatorPattern.test(key)
    }

    private addLabels(values: readonly string[], split: boolean): boolean {
        if (
            this.destroyed ||
            this.disabled ||
            this.busy ||
            values.length === 0
        ) {
            return false
        }
        const pieces = values.flatMap(value =>
            split && this.separatorPattern
                ? value.split(this.separatorPattern)
                : [value]
        )
        const labels: string[] = []
        const seen = new Set(
            this.tokens.map(token => normalizedLabel(token.label))
        )
        const duplicates: string[] = []
        for (const piece of pieces) {
            const label = piece.trim()
            if (!label) {
                continue
            }
            const normalized = normalizedLabel(label)
            if (seen.has(normalized)) {
                duplicates.push(label)
            } else {
                seen.add(normalized)
                labels.push(label)
            }
        }
        if (labels.length === 0) {
            if (duplicates.length > 0) {
                this.reportError({
                    code: "duplicate",
                    message: interpolate(
                        gettext("Duplicate token ignored: %s"),
                        [duplicates[0]]
                    ),
                    labels: duplicates
                })
            }
            return true
        }
        if (this.tokens.length + labels.length > this.maxTokens) {
            this.reportError({
                code: "max-tokens",
                message: interpolate(
                    gettext("A maximum of %s tokens is allowed."),
                    [this.maxTokens]
                ),
                labels
            })
            return false
        }

        let additions: TokenInputToken[]
        try {
            additions = labels.map(label => {
                const token = this.options.createToken(label)
                if (
                    !token ||
                    typeof token.id !== "string" ||
                    token.id.trim().length === 0 ||
                    typeof token.label !== "string" ||
                    token.label.trim().length === 0
                ) {
                    throw new TypeError("Invalid token")
                }
                return copyToken(token)
            })
        } catch {
            this.reportError({
                code: "invalid-token",
                message: gettext("The token could not be created."),
                labels
            })
            return false
        }
        const ids = new Set(this.tokens.map(token => token.id))
        const addedLabels = new Set<string>()
        if (
            additions.some(token => {
                const normalized = normalizedLabel(token.label)
                if (ids.has(token.id) || addedLabels.has(normalized)) {
                    return true
                }
                ids.add(token.id)
                addedLabels.add(normalized)
                return false
            })
        ) {
            this.reportError({
                code: "invalid-token",
                message: gettext("The token could not be created."),
                labels
            })
            return false
        }

        this.tokens = [...this.tokens, ...additions]
        this.input.value = ""
        this.clearError()
        this.renderTokens()
        if (duplicates.length > 0) {
            this.reportError({
                code: "duplicate",
                message: interpolate(gettext("Duplicate token ignored: %s"), [
                    duplicates[0]
                ]),
                labels: duplicates
            })
        }
        this.options.onChange?.(this.getValue(), {
            type: "add",
            added: additions.map(copyToken)
        })
        return true
    }

    private removeToken(index: number): void {
        if (
            this.destroyed ||
            this.disabled ||
            this.busy ||
            index < 0 ||
            index >= this.tokens.length
        ) {
            return
        }
        const activeElement = document.activeElement
        const restoreInputFocus =
            activeElement instanceof HTMLButtonElement &&
            activeElement.hasAttribute("data-token-remove") &&
            this.element.contains(activeElement)
        const [removed] = this.tokens.splice(index, 1)
        this.clearError()
        this.renderTokens()
        if (restoreInputFocus) {
            this.input.focus()
        }
        this.options.onChange?.(this.getValue(), {
            type: "remove",
            removed: copyToken(removed)
        })
    }

    private renderTokens(): void {
        this.tokenList.innerHTML = this.tokens
            .map(
                (token, index) => `
                <span class="fw-token-input-token" role="listitem" data-token-id="${escapeText(token.id)}" data-token-index="${index}">
                    <span class="fw-token-input-token-label">${escapeText(token.label)}</span>
                    <button class="fw-token-input-remove" type="button" data-token-remove aria-label="${escapeText(interpolate(gettext("Remove %s"), [token.label]))}">
                        <span aria-hidden="true">×</span>
                    </button>
                </span>`
            )
            .join("")
        this.statusElement.textContent =
            this.tokens.length === 1
                ? gettext("1 token selected.")
                : interpolate(gettext("%s tokens selected."), [
                      this.tokens.length
                  ])
        this.updateControls()
    }

    private updateControls(): void {
        if (this.destroyed) {
            return
        }
        const unavailable = this.disabled || this.busy
        this.element.classList.toggle("fw-token-input-disabled", this.disabled)
        this.element.classList.toggle("fw-token-input-busy", this.busy)
        this.element.setAttribute("aria-busy", String(this.busy))
        this.input.disabled = this.disabled
        this.input.readOnly = this.busy
        this.tokenList
            .querySelectorAll<HTMLButtonElement>("[data-token-remove]")
            .forEach(button => {
                button.disabled = unavailable
            })
    }

    private clearError(): void {
        if (this.destroyed) {
            return
        }
        this.errorElement.textContent = ""
        this.errorElement.hidden = true
    }

    private reportError(error: TokenInputError): void {
        if (this.destroyed) {
            return
        }
        this.errorElement.hidden = false
        this.errorElement.textContent = error.message
        this.options.onError?.(error)
    }
}
