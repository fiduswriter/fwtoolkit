import {escapeText} from "./basic.js"
import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface RemoteOption {
    value: string
    label: string
    description?: string
}

export type RemoteOptionsLoader = (
    query: string,
    signal: AbortSignal
) => Promise<RemoteOption[]>

export interface RemoteOptionsFieldOptions {
    dom: HTMLElement
    loadOptions: RemoteOptionsLoader
    /** Selection is controlled: accept a choice by passing it to setValue(). */
    value?: RemoteOption | null
    label?: string
    placeholder?: string
    hint?: string
    name?: string
    debounceMs?: number
    minQueryLength?: number
    disabled?: boolean
    busy?: boolean
    onChange?: (value: RemoteOption | null) => void
    onError?: (error: unknown) => void
}

type RequestState = "idle" | "loading" | "ready" | "empty" | "error"

let remoteOptionsFieldIdCounter = 0

const copyOption = (option: RemoteOption): RemoteOption => ({
    value: option.value,
    label: option.label,
    ...(option.description === undefined
        ? {}
        : {description: option.description})
})

const isRemoteOption = (value: unknown): value is RemoteOption => {
    if (!value || typeof value !== "object") {
        return false
    }
    const option = value as Partial<RemoteOption>
    return (
        typeof option.value === "string" &&
        option.value.length > 0 &&
        typeof option.label === "string" &&
        option.label.trim().length > 0 &&
        (option.description === undefined ||
            typeof option.description === "string")
    )
}

const normalizeOption = (value: RemoteOption | null): RemoteOption | null =>
    isRemoteOption(value) ? copyOption(value) : null

const nonNegativeInteger = (
    value: number | undefined,
    fallback: number
): number =>
    value === undefined || !Number.isFinite(value)
        ? fallback
        : Math.max(0, Math.floor(value))

export class RemoteOptionsField {
    readonly element: HTMLElement

    private readonly options: RemoteOptionsFieldOptions
    private readonly id: string
    private readonly input: HTMLInputElement
    private readonly hiddenInput: HTMLInputElement
    private readonly popup: HTMLElement
    private readonly listbox: HTMLElement
    private readonly stateElement: HTMLElement
    private readonly statusElement: HTMLElement
    private readonly retryButton: HTMLButtonElement
    private readonly clearButton: HTMLButtonElement
    private readonly listenerController = new AbortController()
    private readonly debounceMs: number
    private readonly minQueryLength: number
    private selected: RemoteOption | null
    private availableOptions: RemoteOption[] = []
    private query = ""
    private lastQuery = ""
    private state: RequestState = "idle"
    private activeIndex = -1
    private pendingActive: "first" | "last" | null = null
    private open = false
    private disabled: boolean
    private busy: boolean
    private requestGeneration = 0
    private controller: AbortController | null = null
    private timer: number | null = null
    private destroyed = false

    constructor(options: RemoteOptionsFieldOptions) {
        ensureCSS(staticUrl("css/fwtoolkit/remote_options_field.css"))
        this.options = options
        this.id = `fw-remote-options-field-${++remoteOptionsFieldIdCounter}`
        this.debounceMs = nonNegativeInteger(options.debounceMs, 250)
        this.minQueryLength = nonNegativeInteger(options.minQueryLength, 0)
        this.selected = normalizeOption(options.value ?? null)
        this.disabled = !!options.disabled
        this.busy = !!options.busy
        this.query = this.selected?.label ?? ""

        const label = options.label || gettext("Remote option")
        const placeholder = options.placeholder || gettext("Search options")
        const hint = options.hint || gettext("Type to search for options.")
        const name = options.name || "remote_option"
        this.element = document.createElement("section")
        this.element.className = "fw-remote-options-field"
        this.element.innerHTML = `
            <label id="${this.id}-label" class="fw-remote-options-field-label" for="${this.id}-input">${escapeText(label)}</label>
            <div class="fw-remote-options-field-control">
                <input
                    id="${this.id}-input"
                    class="fw-remote-options-field-input"
                    type="text"
                    role="combobox"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="${escapeText(placeholder)}"
                    aria-autocomplete="list"
                    aria-haspopup="listbox"
                    aria-expanded="false"
                    aria-controls="${this.id}-listbox"
                    aria-describedby="${this.id}-hint ${this.id}-status"
                />
                <button class="fw-remote-options-field-clear" type="button" data-remote-clear aria-label="${escapeText(gettext("Clear selection"))}" title="${escapeText(gettext("Clear selection"))}" hidden>
                    <span aria-hidden="true">×</span>
                </button>
                <div class="fw-remote-options-field-popup" data-remote-popup hidden>
                    <p class="fw-remote-options-field-state" data-remote-state></p>
                    <ul id="${this.id}-listbox" class="fw-remote-options-field-listbox" role="listbox" aria-labelledby="${this.id}-label" hidden></ul>
                    <button class="fw-remote-options-field-retry" type="button" data-remote-retry hidden>${escapeText(gettext("Retry"))}</button>
                </div>
            </div>
            <p id="${this.id}-hint" class="fw-remote-options-field-hint">${escapeText(hint)}</p>
            <p id="${this.id}-status" class="fw-remote-options-field-visually-hidden" role="status" aria-live="polite" aria-atomic="true"></p>
            <input class="fw-remote-options-field-value" type="hidden" name="${escapeText(name)}" />
        `
        options.dom.replaceChildren(this.element)
        this.input = this.element.querySelector<HTMLInputElement>(
            ".fw-remote-options-field-input"
        )!
        this.hiddenInput = this.element.querySelector<HTMLInputElement>(
            ".fw-remote-options-field-value"
        )!
        this.popup = this.element.querySelector<HTMLElement>(
            "[data-remote-popup]"
        )!
        this.listbox = this.element.querySelector<HTMLElement>(
            ".fw-remote-options-field-listbox"
        )!
        this.stateElement = this.element.querySelector<HTMLElement>(
            "[data-remote-state]"
        )!
        this.statusElement =
            this.element.querySelector<HTMLElement>('[role="status"]')!
        this.retryButton = this.element.querySelector<HTMLButtonElement>(
            "[data-remote-retry]"
        )!
        this.clearButton = this.element.querySelector<HTMLButtonElement>(
            "[data-remote-clear]"
        )!
        this.input.value = this.query
        this.hiddenInput.value = this.selected?.value ?? ""

        const signal = this.listenerController.signal
        this.input.addEventListener(
            "focus",
            () => {
                if (
                    this.state === "idle" &&
                    this.availableOptions.length === 0
                ) {
                    this.search(this.query)
                } else if (this.state !== "loading") {
                    this.open = true
                    this.render()
                }
            },
            {signal}
        )
        this.input.addEventListener(
            "input",
            () => {
                if (this.disabled || this.busy || this.destroyed) {
                    return
                }
                this.query = this.input.value
                this.search(this.query)
            },
            {signal}
        )
        this.input.addEventListener(
            "click",
            () => {
                if (
                    this.state === "ready" ||
                    this.state === "empty" ||
                    this.state === "error"
                ) {
                    this.open = true
                    this.render()
                }
            },
            {signal}
        )
        this.input.addEventListener(
            "keydown",
            event => this.handleKeydown(event),
            {signal}
        )
        this.element.addEventListener(
            "focusout",
            event => {
                const next = event.relatedTarget
                if (!(next instanceof Node) || !this.element.contains(next)) {
                    this.closePopup()
                }
            },
            {signal}
        )
        this.popup.addEventListener(
            "mousedown",
            event => event.preventDefault(),
            {signal}
        )
        this.listbox.addEventListener(
            "click",
            event => {
                const option = (event.target as Element).closest<HTMLElement>(
                    "[data-option-index]"
                )
                if (option && this.listbox.contains(option)) {
                    this.choose(Number(option.dataset.optionIndex))
                }
            },
            {signal}
        )
        this.listbox.addEventListener(
            "mousemove",
            event => {
                const option = (event.target as Element).closest<HTMLElement>(
                    "[data-option-index]"
                )
                if (option && this.listbox.contains(option)) {
                    this.setActiveIndex(Number(option.dataset.optionIndex))
                }
            },
            {signal}
        )
        this.retryButton.addEventListener("click", () => this.retry(), {signal})
        this.clearButton.addEventListener(
            "click",
            () => {
                if (!this.disabled && !this.busy && this.selected) {
                    this.options.onChange?.(null)
                }
            },
            {signal}
        )
        document.addEventListener(
            "pointerdown",
            event => {
                if (
                    event.target instanceof Node &&
                    !this.element.contains(event.target)
                ) {
                    this.closePopup()
                }
            },
            {signal}
        )
        this.render()
    }

    getValue(): RemoteOption | null {
        return this.selected ? copyOption(this.selected) : null
    }

    setValue(value: RemoteOption | null): void {
        if (this.destroyed) {
            return
        }
        this.cancelRequests()
        this.selected = normalizeOption(value)
        this.query = this.selected?.label ?? ""
        this.lastQuery = this.query
        this.input.value = this.query
        this.hiddenInput.value = this.selected?.value ?? ""
        this.availableOptions = []
        this.activeIndex = -1
        this.pendingActive = null
        this.state = "idle"
        this.open = false
        this.renderOptions()
        this.render()
    }

    setDisabled(disabled: boolean): void {
        if (this.destroyed) {
            return
        }
        this.disabled = disabled
        if (disabled) {
            this.closePopup()
        }
        this.render()
    }

    setBusy(busy: boolean): void {
        if (this.destroyed) {
            return
        }
        this.busy = busy
        if (busy) {
            this.closePopup()
            this.availableOptions = []
            this.activeIndex = -1
            this.state = "idle"
            this.renderOptions()
        }
        this.render()
    }

    focus(): void {
        if (!this.destroyed && !this.disabled) {
            this.input.focus()
        }
    }

    retry(): void {
        this.search(this.lastQuery || this.query, true)
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.listenerController.abort()
        this.cancelRequests()
        this.availableOptions = []
        this.selected = null
        this.element.remove()
    }

    private search(query: string, immediate = false): void {
        if (this.destroyed || this.disabled || this.busy) {
            return
        }
        this.cancelRequests()
        this.query = query
        this.lastQuery = query
        this.availableOptions = []
        this.activeIndex = -1
        this.renderOptions()
        if (query.trim().length < this.minQueryLength) {
            this.state = "idle"
            this.open = false
            this.pendingActive = null
            this.render()
            return
        }
        this.state = "loading"
        this.open = true
        this.render()
        if (immediate || this.debounceMs === 0) {
            this.startRequest(query)
        } else {
            this.timer = window.setTimeout(() => {
                this.timer = null
                this.startRequest(query)
            }, this.debounceMs)
        }
    }

    private startRequest(query: string): void {
        if (this.destroyed || this.disabled || this.busy) {
            return
        }
        this.controller?.abort()
        const controller = new AbortController()
        this.controller = controller
        const generation = ++this.requestGeneration
        this.state = "loading"
        this.open = true
        this.render()

        let request: Promise<RemoteOption[]>
        try {
            request = this.options.loadOptions(query, controller.signal)
        } catch (error) {
            this.handleFailure(error, generation, controller.signal)
            return
        }
        Promise.resolve(request).then(
            values => {
                if (!this.isCurrent(generation, controller.signal)) {
                    return
                }
                if (!Array.isArray(values)) {
                    this.handleFailure(
                        new TypeError(
                            "The options loader returned an invalid response."
                        ),
                        generation,
                        controller.signal
                    )
                    return
                }
                this.controller = null
                this.availableOptions = values
                    .filter(isRemoteOption)
                    .map(copyOption)
                this.state =
                    this.availableOptions.length > 0 ? "ready" : "empty"
                if (this.availableOptions.length > 0) {
                    const selectedIndex = this.selected
                        ? this.availableOptions.findIndex(
                              option => option.value === this.selected?.value
                          )
                        : -1
                    this.activeIndex =
                        this.pendingActive === "last"
                            ? this.availableOptions.length - 1
                            : this.pendingActive === "first" ||
                                selectedIndex < 0
                              ? 0
                              : selectedIndex
                } else {
                    this.activeIndex = -1
                }
                this.pendingActive = null
                this.renderOptions()
                this.render()
            },
            error => this.handleFailure(error, generation, controller.signal)
        )
    }

    private handleFailure(
        error: unknown,
        generation: number,
        signal: AbortSignal
    ): void {
        if (!this.isCurrent(generation, signal)) {
            return
        }
        this.controller = null
        this.availableOptions = []
        this.activeIndex = -1
        this.pendingActive = null
        this.state = "error"
        this.open = true
        this.renderOptions()
        this.render()
        this.options.onError?.(error)
    }

    private isCurrent(generation: number, signal: AbortSignal): boolean {
        return (
            !this.destroyed &&
            generation === this.requestGeneration &&
            !signal.aborted
        )
    }

    private cancelRequests(): void {
        this.requestGeneration++
        if (this.timer !== null) {
            window.clearTimeout(this.timer)
            this.timer = null
        }
        this.controller?.abort()
        this.controller = null
    }

    private handleKeydown(event: KeyboardEvent): void {
        if (this.destroyed || this.disabled || this.busy || event.isComposing) {
            return
        }
        switch (event.key) {
            case "ArrowDown":
            case "ArrowUp":
            case "Home":
            case "End": {
                event.preventDefault()
                const last = event.key === "ArrowUp" || event.key === "End"
                if (!this.open) {
                    this.pendingActive = last ? "last" : "first"
                    if (
                        this.state === "ready" &&
                        this.availableOptions.length > 0
                    ) {
                        this.open = true
                        this.setActiveIndex(
                            last ? this.availableOptions.length - 1 : 0
                        )
                        this.pendingActive = null
                        this.render()
                    } else {
                        this.search(this.query)
                    }
                    return
                }
                if (this.availableOptions.length === 0) {
                    if (this.state === "idle") {
                        this.pendingActive = last ? "last" : "first"
                        this.search(this.query)
                    }
                    return
                }
                if (event.key === "Home") {
                    this.setActiveIndex(0)
                } else if (event.key === "End") {
                    this.setActiveIndex(this.availableOptions.length - 1)
                } else {
                    const direction = event.key === "ArrowDown" ? 1 : -1
                    const current =
                        this.activeIndex < 0
                            ? direction > 0
                                ? -1
                                : 0
                            : this.activeIndex
                    const next =
                        (current + direction + this.availableOptions.length) %
                        this.availableOptions.length
                    this.setActiveIndex(next)
                }
                return
            }
            case "Enter":
                if (this.open && this.activeIndex >= 0) {
                    event.preventDefault()
                    this.choose(this.activeIndex)
                }
                return
            case "Escape":
                if (this.open) {
                    event.preventDefault()
                    event.stopPropagation()
                    this.closePopup(true)
                }
                return
            case "Tab":
                this.closePopup()
                return
            default:
                return
        }
    }

    private setActiveIndex(index: number): void {
        if (index < 0 || index >= this.availableOptions.length) {
            return
        }
        this.activeIndex = index
        this.updateActiveOption()
        this.listbox
            .querySelector<HTMLElement>(`#${this.id}-option-${index}`)
            ?.scrollIntoView?.({block: "nearest"})
    }

    private updateActiveOption(): void {
        this.listbox
            .querySelectorAll<HTMLElement>("[data-option-index]")
            .forEach((option, optionIndex) => {
                option.classList.toggle(
                    "fw-remote-options-field-active",
                    optionIndex === this.activeIndex
                )
            })
        if (this.open && this.activeIndex >= 0) {
            this.input.setAttribute(
                "aria-activedescendant",
                `${this.id}-option-${this.activeIndex}`
            )
        }
    }

    private choose(index: number): void {
        if (
            this.destroyed ||
            this.disabled ||
            this.busy ||
            !this.open ||
            index < 0 ||
            index >= this.availableOptions.length
        ) {
            return
        }
        const option = copyOption(this.availableOptions[index])
        this.closePopup()
        this.options.onChange?.(option)
    }

    private closePopup(restoreSelection = false): void {
        if (this.destroyed) {
            return
        }
        this.cancelRequests()
        this.open = false
        this.pendingActive = null
        if (this.state === "loading") {
            this.state = "idle"
        }
        if (restoreSelection) {
            this.query = this.selected?.label ?? ""
            this.lastQuery = this.query
            this.input.value = this.query
            this.availableOptions = []
            this.activeIndex = -1
            this.state = "idle"
            this.renderOptions()
        }
        this.render()
    }

    private renderOptions(): void {
        if (this.destroyed) {
            return
        }
        this.listbox.innerHTML = this.availableOptions
            .map(
                (option, index) => `
                <li
                    id="${this.id}-option-${index}"
                    class="fw-remote-options-field-option"
                    role="option"
                    aria-selected="${this.selected?.value === option.value}"
                    data-option-index="${index}"
                >
                    <span class="fw-remote-options-field-option-label">${escapeText(option.label)}</span>
                    ${option.description ? `<span class="fw-remote-options-field-option-description">${escapeText(option.description)}</span>` : ""}
                </li>`
            )
            .join("")
        this.updateActiveOption()
    }

    private render(): void {
        if (this.destroyed) {
            return
        }
        const loading = this.state === "loading"
        this.element.classList.toggle(
            "fw-remote-options-field-disabled",
            this.disabled
        )
        this.element.classList.toggle("fw-remote-options-field-busy", this.busy)
        this.element.setAttribute("aria-busy", String(this.busy || loading))
        this.input.disabled = this.disabled
        this.input.readOnly = this.busy
        this.input.setAttribute("aria-expanded", String(this.open))
        if (!this.open || this.activeIndex < 0) {
            this.input.removeAttribute("aria-activedescendant")
        }
        this.popup.hidden = !this.open
        this.popup.dataset.state = this.state
        this.stateElement.classList.toggle(
            "fw-remote-options-field-state-error",
            this.state === "error"
        )
        this.listbox.hidden = this.availableOptions.length === 0
        this.retryButton.hidden = this.state !== "error"
        this.retryButton.disabled = this.disabled || this.busy
        this.clearButton.hidden = !this.selected
        this.clearButton.disabled = this.disabled || this.busy
        this.hiddenInput.disabled = this.disabled
        this.stateElement.textContent = this.stateMessage()
        this.statusElement.textContent = this.statusMessage()
    }

    private stateMessage(): string {
        switch (this.state) {
            case "loading":
                return gettext("Loading options…")
            case "ready":
                return interpolate(gettext("%s options available."), [
                    this.availableOptions.length
                ])
            case "empty":
                return gettext("No options found.")
            case "error":
                return gettext("Options could not be loaded.")
            default:
                return ""
        }
    }

    private statusMessage(): string {
        if (this.state === "loading") {
            return gettext("Loading options…")
        }
        if (this.state === "empty") {
            return gettext("No options found.")
        }
        if (this.state === "error") {
            return gettext("Options could not be loaded. Retry is available.")
        }
        if (this.state === "ready") {
            return interpolate(gettext("%s options available."), [
                this.availableOptions.length
            ])
        }
        if (this.selected) {
            return interpolate(gettext("Selected: %s"), [this.selected.label])
        }
        if (this.minQueryLength > 0) {
            return interpolate(
                gettext("Type at least %s characters to search."),
                [this.minQueryLength]
            )
        }
        return gettext("Type to search for options.")
    }
}
