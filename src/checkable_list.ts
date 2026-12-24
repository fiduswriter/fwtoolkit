import {ensureCSS} from "./network.js"
import {escapeText} from "./basic.js"
import {staticUrl} from "./settings.js"

export interface CheckableListOption {
    id: string | number
    label: string
}

export interface CheckableListOptions {
    dom: HTMLElement
    options: CheckableListOption[]
    initialValue?: (string | number)[]
    multiple?: boolean
    onChange?: (selected: (string | number)[]) => void
}

/**
 * A list of checkable labels for single or multiple selection.
 *
 * Each option wraps a real checkbox so the list is fully keyboard usable
 * (Tab to focus, Space to toggle). The visible label box handles pointer
 * clicks and keeps the checked class and selected set in sync.
 */
export class CheckableList {
    dom: HTMLElement
    options: CheckableListOptions
    private selected: Set<string | number>

    constructor(options: CheckableListOptions) {
        this.options = options
        this.dom = options.dom
        this.selected = new Set(options.initialValue || [])
        ensureCSS(staticUrl("css/fwtoolkit/checkable_list.css"))
        this.render()
    }

    get value(): (string | number)[] {
        return Array.from(this.selected)
    }

    private render(): void {
        this.dom.innerHTML = this.options.options
            .map(option => {
                const checked = this.selected.has(option.id)
                return `<div class="fw-checkable fw-checkable-label${
                    checked ? " fw-checked" : ""
                }" data-id="${escapeText(String(option.id))}">
                    <input type="checkbox" class="fw-checkable-input" aria-label="${escapeText(option.label)}"${checked ? " checked" : ""}>
                    ${escapeText(option.label)}
                </div>`
            })
            .join("")

        this.dom
            .querySelectorAll<HTMLElement>(".fw-checkable-label")
            .forEach(el => {
                const input = el.querySelector<HTMLInputElement>(
                    ".fw-checkable-input"
                )
                if (!input) {
                    return
                }
                input.addEventListener("change", () =>
                    this.updateSelection(el, input.checked)
                )
                el.addEventListener("click", event => {
                    if (event.target === input) {
                        return
                    }
                    input.checked = !input.checked
                    input.dispatchEvent(new Event("change", {bubbles: true}))
                })
            })
    }

    private updateSelection(el: HTMLElement, checked: boolean): void {
        const id = this.readId(el)
        if (id === null) {
            return
        }

        if (!this.options.multiple && checked) {
            this.dom
                .querySelectorAll<HTMLElement>(".fw-checkable-label.fw-checked")
                .forEach(other => {
                    if (other === el) {
                        return
                    }
                    other.classList.remove("fw-checked")
                    const input = other.querySelector<HTMLInputElement>(
                        ".fw-checkable-input"
                    )
                    if (input) {
                        input.checked = false
                    }
                })
            this.selected.clear()
        }

        if (checked) {
            el.classList.add("fw-checked")
            this.selected.add(id)
        } else {
            el.classList.remove("fw-checked")
            this.selected.delete(id)
        }

        if (this.options.onChange) {
            this.options.onChange(this.value)
        }
    }

    private readId(el: HTMLElement): string | number | null {
        const raw = el.getAttribute("data-id")
        if (raw === null) {
            return null
        }
        // If all options use numeric ids, return a number for consistency.
        const allNumeric = this.options.options.every(
            option => typeof option.id === "number"
        )
        return allNumeric ? Number(raw) : raw
    }
}
