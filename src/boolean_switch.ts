import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"

export interface BooleanSwitchOptions {
    id?: string
    name?: string
    label?: string
    description?: string
    checked?: boolean
    disabled?: boolean
    onLabel?: string
    offLabel?: string
    onChange?: (checked: boolean) => void
}

let booleanSwitchId = 0

/** An accessible switch backed by one real checkbox. */
export class BooleanSwitch {
    readonly element: HTMLDivElement
    readonly input: HTMLInputElement

    private readonly options: BooleanSwitchOptions
    private readonly descriptionId: string
    private readonly description: HTMLParagraphElement
    private readonly state: HTMLSpanElement
    private disabled: boolean
    private destroyed = false

    private readonly handleChange = (): void => {
        if (!this.destroyed) {
            this.renderState()
            this.options.onChange?.(this.input.checked)
        }
    }

    constructor(options: BooleanSwitchOptions = {}) {
        this.options = options
        const id = options.id ?? `fw-boolean-switch-${++booleanSwitchId}`
        this.descriptionId = `${id}-description`
        this.disabled = options.disabled ?? false

        ensureCSS(staticUrl("css/fwtoolkit/boolean_switch.css"))

        this.element = document.createElement("div")
        this.element.className = "fw-boolean-switch"

        const label = document.createElement("label")
        label.className = "fw-boolean-switch-label"
        label.htmlFor = id

        this.input = document.createElement("input")
        this.input.className = "fw-boolean-switch-input"
        this.input.type = "checkbox"
        this.input.id = id
        this.input.name = options.name ?? ""
        this.input.checked = options.checked ?? false
        this.input.disabled = this.disabled
        this.input.setAttribute("role", "switch")
        this.input.setAttribute("aria-describedby", this.descriptionId)

        const track = document.createElement("span")
        track.className = "fw-boolean-switch-track"
        track.setAttribute("aria-hidden", "true")
        const thumb = document.createElement("span")
        thumb.className = "fw-boolean-switch-thumb"
        track.appendChild(thumb)

        const text = document.createElement("span")
        text.className = "fw-boolean-switch-text"
        const labelText = document.createElement("span")
        labelText.className = "fw-boolean-switch-label-text"
        labelText.textContent = options.label ?? gettext("Enabled")
        this.state = document.createElement("span")
        this.state.className = "fw-boolean-switch-state"
        this.state.setAttribute("aria-hidden", "true")
        text.append(labelText, this.state)
        label.append(this.input, track, text)

        this.description = document.createElement("p")
        this.description.id = this.descriptionId
        this.description.className = "fw-boolean-switch-description"
        this.description.textContent = options.description ?? ""
        this.description.hidden = !this.description.textContent

        this.element.append(label, this.description)
        this.input.addEventListener("change", this.handleChange)
        this.renderState()
        this.updateState()
    }

    private renderState(): void {
        this.input.setAttribute("aria-checked", String(this.input.checked))
        this.state.textContent = this.input.checked
            ? (this.options.onLabel ?? gettext("On"))
            : (this.options.offLabel ?? gettext("Off"))
    }

    private updateState(): void {
        if (this.destroyed) {
            return
        }
        this.input.disabled = this.disabled
        this.element.classList.toggle("fw-disabled", this.disabled)
        this.element.setAttribute("aria-disabled", String(this.disabled))
    }

    get checked(): boolean {
        return this.input.checked
    }

    set checked(value: boolean) {
        this.setChecked(value)
    }

    setChecked(checked: boolean): void {
        this.input.checked = checked
        this.renderState()
    }

    setDisabled(disabled: boolean): void {
        this.disabled = disabled
        this.updateState()
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.input.removeEventListener("change", this.handleChange)
        this.element.remove()
    }
}
