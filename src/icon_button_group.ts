import {normalizeIconName} from "./action_toolbar.js"
import {ensureCSS} from "./network.js"
import {staticUrl} from "./settings.js"

export interface IconButtonGroupItem {
    id: string
    label: string
    icon?: string
    tooltip?: string
    showLabel?: boolean
    disabled?: boolean
    selected?: boolean
    onActivate: () => void
}

export interface IconButtonGroupOptions {
    label: string
    items?: readonly IconButtonGroupItem[]
    selection?: "none" | "single" | "multiple"
    rovingFocus?: boolean
}

interface IconButtonRecord {
    item: IconButtonGroupItem
    button: HTMLButtonElement
    icon: HTMLElement
    label: HTMLElement
}

const copyItem = (item: IconButtonGroupItem): IconButtonGroupItem => ({...item})

const validateItems = (items: readonly IconButtonGroupItem[]): void => {
    const ids = new Set<string>()
    items.forEach(item => {
        if (
            !item ||
            typeof item.id !== "string" ||
            item.id.length === 0 ||
            ids.has(item.id)
        ) {
            throw new TypeError(
                "Icon button group items require unique, non-empty string IDs."
            )
        }
        if (
            typeof item.label !== "string" ||
            item.label.trim().length === 0 ||
            typeof item.onActivate !== "function"
        ) {
            throw new TypeError(
                `Icon button group item "${item.id}" requires a label and callback.`
            )
        }
        ids.add(item.id)
    })
}

/** Grouped native icon buttons with optional selection and roving focus. */
export class IconButtonGroup {
    readonly element: HTMLElement

    private readonly selection: "none" | "single" | "multiple"
    private readonly rovingFocus: boolean
    private readonly controller = new AbortController()
    private readonly records = new Map<string, IconButtonRecord>()
    private items: IconButtonGroupItem[] = []
    private rovingId: string | null = null
    private destroyed = false

    constructor(options: IconButtonGroupOptions) {
        ensureCSS(staticUrl("css/fwtoolkit/icon_button_group.css"))
        this.selection = options.selection ?? "none"
        this.rovingFocus = options.rovingFocus ?? false
        this.element = document.createElement("div")
        this.element.className = "fw-icon-button-group"
        this.element.setAttribute("role", "group")
        this.element.setAttribute("aria-label", options.label)
        this.element.addEventListener("click", event => this.onClick(event), {
            signal: this.controller.signal
        })
        this.element.addEventListener(
            "keydown",
            event => this.onKeyDown(event),
            {
                signal: this.controller.signal
            }
        )
        this.element.addEventListener(
            "focusin",
            event => {
                const button =
                    event.target instanceof Element
                        ? event.target.closest<HTMLButtonElement>(
                              "button.fw-icon-button-group__button"
                          )
                        : null
                if (button && this.element.contains(button)) {
                    this.rovingId = button.dataset.itemId ?? null
                    this.updateTabStops()
                }
            },
            {signal: this.controller.signal}
        )
        if (options.items) {
            this.setItems(options.items)
        }
    }

    getSelectedIds(): string[] {
        return this.items.filter(item => item.selected).map(item => item.id)
    }

    getItemElement(id: string): HTMLButtonElement | undefined {
        return this.records.get(id)?.button
    }

    setItems(items: readonly IconButtonGroupItem[]): void {
        if (this.destroyed) {
            return
        }
        validateItems(items)
        const focusedId =
            document.activeElement instanceof HTMLButtonElement &&
            this.element.contains(document.activeElement)
                ? document.activeElement.dataset.itemId
                : undefined
        let nextItems = items.map(copyItem)
        if (this.selection === "none") {
            nextItems.forEach(item => delete item.selected)
        }
        if (this.selection === "single") {
            let selectedFound = false
            nextItems = nextItems.map(item => {
                if (item.selected && !selectedFound) {
                    selectedFound = true
                    return item
                }
                return item.selected === undefined
                    ? item
                    : {...item, selected: false}
            })
        }
        const nextIds = new Set(nextItems.map(item => item.id))
        this.records.forEach((record, id) => {
            if (!nextIds.has(id)) {
                record.button.remove()
                this.records.delete(id)
            }
        })
        this.items = nextItems
        nextItems.forEach(item => {
            const record = this.records.get(item.id)
            if (record) {
                this.updateRecord(record, item)
            } else {
                this.records.set(item.id, this.createRecord(item))
            }
        })
        const buttons = nextItems.map(item => this.records.get(item.id)!.button)
        buttons.forEach((button, index) => {
            if (this.element.children[index] !== button) {
                this.element.insertBefore(
                    button,
                    this.element.children[index] ?? null
                )
            }
        })
        Array.from(this.element.children).forEach(child => {
            if (!buttons.includes(child as HTMLButtonElement)) {
                child.remove()
            }
        })
        if (
            !this.rovingId ||
            !nextItems.some(item => item.id === this.rovingId && !item.disabled)
        ) {
            this.rovingId =
                nextItems.find(item => item.selected && !item.disabled)?.id ??
                nextItems.find(item => !item.disabled)?.id ??
                null
        }
        this.updateTabStops()
        if (focusedId) {
            const button = this.records.get(focusedId)?.button
            if (
                button &&
                !button.disabled &&
                document.activeElement !== button
            ) {
                button.focus({preventScroll: true})
            }
        }
    }

    update(
        id: string,
        patch: Partial<Omit<IconButtonGroupItem, "id">>
    ): boolean {
        if (this.destroyed || !this.items.some(item => item.id === id)) {
            return false
        }
        this.setItems(
            this.items.map(item =>
                item.id === id ? {...item, ...patch} : item
            )
        )
        return true
    }

    setSelected(id: string, selected: boolean): boolean {
        if (this.destroyed || this.selection === "none") {
            return false
        }
        if (!this.items.some(item => item.id === id)) {
            return false
        }
        this.items = this.items.map(item => {
            if (this.selection === "single") {
                return {...item, selected: item.id === id ? selected : false}
            }
            return item.id === id ? {...item, selected} : item
        })
        this.items.forEach(item =>
            this.updateRecord(this.records.get(item.id)!, item)
        )
        this.updateTabStops()
        return true
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.controller.abort()
        this.records.clear()
        this.items = []
        this.rovingId = null
        this.element.replaceChildren()
        this.element.remove()
    }

    private createRecord(item: IconButtonGroupItem): IconButtonRecord {
        const button = document.createElement("button")
        button.type = "button"
        button.className = "fw-icon-button-group__button"
        button.dataset.itemId = item.id
        const icon = document.createElement("i")
        icon.className = "fw-icon-button-group__icon"
        icon.setAttribute("aria-hidden", "true")
        const label = document.createElement("span")
        label.className = "fw-icon-button-group__label"
        button.append(icon, label)
        const record = {item, button, icon, label}
        this.updateRecord(record, item)
        return record
    }

    private updateRecord(
        record: IconButtonRecord,
        item: IconButtonGroupItem
    ): void {
        record.item = item
        record.button.disabled = item.disabled === true
        record.button.setAttribute("aria-label", item.label)
        record.button.title = item.tooltip ?? item.label
        if (item.selected === undefined) {
            record.button.removeAttribute("aria-pressed")
        } else {
            record.button.setAttribute("aria-pressed", String(item.selected))
        }
        const iconName = normalizeIconName(item.icon)
        record.icon.hidden = !iconName
        record.icon.className = iconName
            ? `fw-icon-button-group__icon fa fa-${iconName}`
            : "fw-icon-button-group__icon"
        const showLabel = item.showLabel ?? !iconName
        record.button.classList.toggle(
            "fw-icon-button-group__button--text",
            showLabel
        )
        // The text node is the accessible name source; the icon is decorative.
        record.label.textContent = item.label
    }

    private updateTabStops(): void {
        this.records.forEach((record, id) => {
            record.button.tabIndex =
                !record.item.disabled &&
                (!this.rovingFocus || id === this.rovingId)
                    ? 0
                    : -1
        })
    }

    private onClick(event: MouseEvent): void {
        const target =
            event.target instanceof Element
                ? event.target.closest<HTMLButtonElement>(
                      "button.fw-icon-button-group__button"
                  )
                : null
        if (!target || !this.element.contains(target)) {
            return
        }
        const record = this.records.get(target.dataset.itemId ?? "")
        if (
            !record ||
            record.button !== target ||
            record.item.disabled ||
            target.disabled
        ) {
            return
        }
        this.rovingId = record.item.id
        if (this.selection === "single") {
            this.setSelected(record.item.id, true)
        } else if (this.selection === "multiple") {
            this.setSelected(record.item.id, !record.item.selected)
        }
        this.updateTabStops()
        record.item.onActivate()
    }

    private onKeyDown(event: KeyboardEvent): void {
        if (!this.rovingFocus) {
            return
        }
        const buttons = Array.from(
            this.element.querySelectorAll<HTMLButtonElement>(
                "button.fw-icon-button-group__button:not(:disabled)"
            )
        )
        if (!buttons.length) {
            return
        }
        const currentIndex = buttons.indexOf(
            document.activeElement as HTMLButtonElement
        )
        if (currentIndex === -1) {
            return
        }
        let nextIndex: number | undefined
        switch (event.key) {
            case "ArrowRight":
            case "ArrowDown":
                nextIndex = (currentIndex + 1) % buttons.length
                break
            case "ArrowLeft":
            case "ArrowUp":
                nextIndex = (currentIndex - 1 + buttons.length) % buttons.length
                break
            case "Home":
                nextIndex = 0
                break
            case "End":
                nextIndex = buttons.length - 1
                break
        }
        if (nextIndex !== undefined) {
            event.preventDefault()
            buttons[nextIndex].focus()
        }
    }
}
