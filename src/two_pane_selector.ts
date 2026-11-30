import {ensureCSS} from "./network.js"
import {escapeText} from "./basic.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface TwoPaneSelectorOptions<T> {
    dom: HTMLElement
    availableItems: T[]
    selectedItems?: T[]
    renderItem: (item: T) => string
    getItemId: (item: T) => string
    getItemLabel?: (item: T) => string
    addButtonTitle?: string
    removeButtonTitle?: string
    leftTitle?: string
    rightTitle?: string
    multiple?: boolean
    transferMode?: "move" | "clone"
    sortable?: boolean
    onChange?: (selected: T[]) => void
    onReorder?: (selected: T[]) => void
}

type Pane = "left" | "right"

type FocusTarget = {
    id: string
    action?: "up" | "down"
}

let selectorIdCounter = 0

export class TwoPaneSelector<T> {
    dom: HTMLElement
    options: TwoPaneSelectorOptions<T>
    private available: T[]
    private selected: T[]
    private readonly statusId: string
    private dragId: string | null = null

    constructor(options: TwoPaneSelectorOptions<T>) {
        this.options = options
        this.dom = options.dom
        this.available = options.availableItems.slice()
        this.selected = options.selectedItems?.slice() || []
        this.statusId = `fw-two-pane-status-${++selectorIdCounter}`
        ensureCSS(staticUrl("css/fwtoolkit/two_pane_selector.css"))
        this.render()
    }

    get selectedItems(): T[] {
        return this.selected.slice()
    }

    setAvailableItems(items: T[]): void {
        this.available = items.slice()
        this.renderPane("left", this.available)
        this.updateButtons()
    }

    setSelectedItems(items: T[]): void {
        this.selected = items.slice()
        this.renderPane("right", this.selected)
        this.updateButtons()
        this.notifyChange()
    }

    destroy(): void {
        this.dragId = null
        this.dom.replaceChildren()
    }

    private render(): void {
        const {
            leftTitle,
            rightTitle,
            addButtonTitle,
            removeButtonTitle,
            sortable
        } = this.options
        this.dom.innerHTML = `<div class="fw-two-pane-selector">
            <div class="fw-ar-container fw-two-pane-left">
                ${
                    leftTitle
                        ? `<h3 class="fw-green-title">${escapeText(leftTitle)}</h3>`
                        : ""
                }
                <div class="fw-two-pane-list" data-pane="left" role="group" aria-label="${escapeText(leftTitle || gettext("Available items"))}"></div>
            </div>
            <div class="fw-two-pane-controls">
                <button class="fw-button fw-large fw-square fw-light fw-ar-button fw-two-pane-add" type="button" title="${escapeText(addButtonTitle || gettext("Add"))}" aria-label="${escapeText(addButtonTitle || gettext("Add"))}">
                    <i class="fa-solid fa-caret-right" aria-hidden="true"></i>
                </button>
                ${
                    removeButtonTitle
                        ? `<button class="fw-button fw-large fw-square fw-light fw-ar-button fw-two-pane-remove" type="button" title="${escapeText(removeButtonTitle)}" aria-label="${escapeText(removeButtonTitle)}">
                    <i class="fa-solid fa-caret-left" aria-hidden="true"></i>
                </button>`
                        : ""
                }
            </div>
            <div class="fw-ar-container fw-two-pane-right">
                ${
                    rightTitle
                        ? `<h3 class="fw-green-title">${escapeText(rightTitle)}</h3>`
                        : ""
                }
                <div class="fw-two-pane-list" data-pane="right" role="group" aria-label="${escapeText(rightTitle || gettext("Selected items"))}"></div>
            </div>
        </div>
        <div id="${this.statusId}" class="fw-two-pane-status" role="status" aria-live="polite" aria-atomic="true"></div>`

        this.renderPane("left", this.available)
        this.renderPane("right", this.selected)
        this.dom
            .querySelector(".fw-two-pane-add")
            ?.addEventListener("click", () => this.handleAdd())
        this.dom
            .querySelector(".fw-two-pane-remove")
            ?.addEventListener("click", () => this.handleRemove())
        if (sortable) {
            this.dom
                .querySelector(".fw-two-pane-selector")
                ?.classList.add("fw-two-pane-sortable")
        }
        this.updateButtons()
    }

    private renderPane(
        side: Pane,
        items: T[],
        focusTarget?: FocusTarget
    ): void {
        const list = this.dom.querySelector(
            `.fw-two-pane-list[data-pane="${side}"]`
        ) as HTMLElement
        list.innerHTML = items
            .map((item, index) => {
                const id = this.options.getItemId(item)
                const label = this.getItemLabel(item)
                const readOnly =
                    side === "right" && !this.options.removeButtonTitle
                const draggable = side === "right" && !!this.options.sortable
                const moveUpLabel = interpolate(gettext("Move %s up"), [
                    label || gettext("Item")
                ])
                const moveDownLabel = interpolate(gettext("Move %s down"), [
                    label || gettext("Item")
                ])
                return `<div class="fw-two-pane-row" data-id="${escapeText(id)}"${draggable ? ' draggable="true"' : ""}>
                    <button class="fw-two-pane-item" type="button" data-id="${escapeText(id)}" aria-pressed="false" aria-label="${escapeText(label)}" title="${escapeText(label)}"${readOnly ? " disabled" : ""}>
                        ${this.options.renderItem(item)}
                    </button>
                    ${
                        side === "right" && this.options.sortable
                            ? `<span class="fw-two-pane-order-actions">
                        <button class="fw-two-pane-order" type="button" data-action="up" data-id="${escapeText(id)}" aria-label="${escapeText(moveUpLabel)}" title="${escapeText(moveUpLabel)}"${index === 0 ? " disabled" : ""}><i class="fa-solid fa-chevron-up" aria-hidden="true"></i></button>
                        <button class="fw-two-pane-order" type="button" data-action="down" data-id="${escapeText(id)}" aria-label="${escapeText(moveDownLabel)}" title="${escapeText(moveDownLabel)}"${index === items.length - 1 ? " disabled" : ""}><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
                    </span>`
                            : ""
                    }
                </div>`
            })
            .join("")

        list.querySelectorAll<HTMLButtonElement>(".fw-two-pane-item").forEach(
            button => {
                const id = button.dataset.id as string
                button.addEventListener("click", () =>
                    this.handleItemClick(side, id)
                )
                button.addEventListener("keydown", event =>
                    this.handleItemKeyDown(event, side)
                )
            }
        )
        list.querySelectorAll<HTMLButtonElement>(".fw-two-pane-order").forEach(
            button => {
                button.addEventListener("click", () => {
                    const id = button.dataset.id as string
                    const direction = button.dataset.action === "up" ? -1 : 1
                    this.reorder(id, direction, {
                        id,
                        action: button.dataset.action as "up" | "down"
                    })
                })
            }
        )
        if (side === "right" && this.options.sortable) {
            list.querySelectorAll<HTMLElement>(".fw-two-pane-row").forEach(
                row => {
                    row.addEventListener("dragstart", event =>
                        this.handleDragStart(event, row.dataset.id as string)
                    )
                    row.addEventListener("dragover", event =>
                        this.handleDragOver(event, row)
                    )
                    row.addEventListener("drop", event =>
                        this.handleDrop(event, row.dataset.id as string)
                    )
                    row.addEventListener("dragend", () => this.clearDragState())
                }
            )
        }
        if (focusTarget) {
            this.focusItem(side, focusTarget)
        }
    }

    private handleItemClick(side: Pane, id: string): void {
        if (side === "right" && !this.options.removeButtonTitle) {
            return
        }
        const button = this.findItemButton(side, id)
        const isSelected = button?.getAttribute("aria-pressed") === "true"
        if (!this.options.multiple && side === "left") {
            this.dom
                .querySelectorAll<HTMLButtonElement>(
                    '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item'
                )
                .forEach(item => {
                    item.classList.remove("fw-selected")
                    item.setAttribute("aria-pressed", "false")
                })
        }
        button?.classList.toggle("fw-selected", !isSelected)
        button?.setAttribute("aria-pressed", String(!isSelected))
        this.updateButtons()
    }

    private handleItemKeyDown(event: KeyboardEvent, side: Pane): void {
        const buttons = Array.from(
            this.dom.querySelectorAll<HTMLButtonElement>(
                `.fw-two-pane-list[data-pane="${side}"] .fw-two-pane-item:not(:disabled)`
            )
        )
        const current = buttons.indexOf(
            event.currentTarget as HTMLButtonElement
        )
        let next: number
        switch (event.key) {
            case "ArrowDown":
            case "ArrowRight":
                next = (current + 1) % buttons.length
                break
            case "ArrowUp":
            case "ArrowLeft":
                next = (current - 1 + buttons.length) % buttons.length
                break
            case "Home":
                next = 0
                break
            case "End":
                next = buttons.length - 1
                break
            default:
                return
        }
        event.preventDefault()
        buttons[next]?.focus()
    }

    private handleAdd(): void {
        const ids = this.getSelectedIds("left")
        if (!ids.length) {
            return
        }
        const moved: T[] = []
        this.available = this.available.filter(item => {
            const id = this.options.getItemId(item)
            if (ids.includes(id)) {
                moved.push(item)
                return this.options.transferMode === "clone"
            }
            return true
        })
        const selectedIds = new Set(
            this.selected.map(item => this.options.getItemId(item))
        )
        this.selected.push(
            ...moved.filter(
                item => !selectedIds.has(this.options.getItemId(item))
            )
        )
        this.renderPane("left", this.available)
        this.renderPane("right", this.selected)
        this.updateButtons()
        this.notifyChange()
        this.announce(
            `${gettext("Selected")}: ${moved.map(item => this.getItemLabel(item)).join(", ")}`
        )
    }

    private handleRemove(): void {
        const ids = this.getSelectedIds("right")
        if (!ids.length) {
            return
        }
        const moved: T[] = []
        this.selected = this.selected.filter(item => {
            const id = this.options.getItemId(item)
            if (ids.includes(id)) {
                moved.push(item)
                return false
            }
            return true
        })
        if (this.options.transferMode !== "clone") {
            const availableIds = new Set(
                this.available.map(item => this.options.getItemId(item))
            )
            this.available.push(
                ...moved.filter(
                    item => !availableIds.has(this.options.getItemId(item))
                )
            )
        }
        this.renderPane("right", this.selected)
        this.renderPane("left", this.available)
        this.updateButtons()
        this.notifyChange()
        this.announce(
            `${gettext("Removed")}: ${moved.map(item => this.getItemLabel(item)).join(", ")}`
        )
    }

    private reorder(
        id: string,
        direction: -1 | 1,
        focusTarget: FocusTarget
    ): void {
        const currentIndex = this.selected.findIndex(
            item => this.options.getItemId(item) === id
        )
        const nextIndex = currentIndex + direction
        if (
            currentIndex < 0 ||
            nextIndex < 0 ||
            nextIndex >= this.selected.length
        ) {
            return
        }
        const [item] = this.selected.splice(currentIndex, 1)
        this.selected.splice(nextIndex, 0, item)
        this.renderPane("right", this.selected, focusTarget)
        this.notifyChange()
        this.options.onReorder?.(this.selected.slice())
        this.announce(
            `${gettext("Order updated")}: ${this.getItemLabel(item)} (${nextIndex + 1}/${this.selected.length})`
        )
    }

    private handleDragStart(event: DragEvent, id: string): void {
        if (!this.options.sortable || !event.dataTransfer) {
            event.preventDefault()
            return
        }
        this.dragId = id
        event.dataTransfer.effectAllowed = "move"
        event.dataTransfer.setData("text/plain", id)
        ;(event.currentTarget as HTMLElement).classList.add("fw-dragging")
    }

    private handleDragOver(event: DragEvent, row: HTMLElement): void {
        if (!this.dragId) {
            return
        }
        event.preventDefault()
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "move"
        }
        this.dom
            .querySelectorAll(".fw-two-pane-row.fw-drop-target")
            .forEach(element => element.classList.remove("fw-drop-target"))
        row.classList.add("fw-drop-target")
    }

    private handleDrop(event: DragEvent, targetId: string): void {
        event.preventDefault()
        const sourceId = this.dragId
        this.clearDragState()
        if (!sourceId || sourceId === targetId) {
            return
        }
        const sourceIndex = this.selected.findIndex(
            item => this.options.getItemId(item) === sourceId
        )
        const targetIndex = this.selected.findIndex(
            item => this.options.getItemId(item) === targetId
        )
        if (sourceIndex < 0 || targetIndex < 0) {
            return
        }
        const [item] = this.selected.splice(sourceIndex, 1)
        this.selected.splice(targetIndex, 0, item)
        this.renderPane("right", this.selected, {id: sourceId})
        this.notifyChange()
        this.options.onReorder?.(this.selected.slice())
        this.announce(
            `${gettext("Order updated")}: ${this.getItemLabel(item)} (${targetIndex + 1}/${this.selected.length})`
        )
    }

    private clearDragState(): void {
        this.dragId = null
        this.dom
            .querySelectorAll(".fw-dragging, .fw-drop-target")
            .forEach(element =>
                element.classList.remove("fw-dragging", "fw-drop-target")
            )
    }

    private getSelectedIds(side: Pane): string[] {
        return Array.from(
            this.dom.querySelectorAll<HTMLButtonElement>(
                `.fw-two-pane-list[data-pane="${side}"] .fw-two-pane-item[aria-pressed="true"]`
            )
        ).map(button => button.dataset.id as string)
    }

    private getItemLabel(item: T): string {
        return this.options.getItemLabel?.(item) ?? this.options.getItemId(item)
    }

    private findItemButton(side: Pane, id: string): HTMLButtonElement | null {
        const rows = Array.from(
            this.dom.querySelectorAll<HTMLElement>(
                `.fw-two-pane-list[data-pane="${side}"] .fw-two-pane-row`
            )
        )
        const row = rows.find(element => element.dataset.id === id)
        return (
            row?.querySelector<HTMLButtonElement>(".fw-two-pane-item") ?? null
        )
    }

    private focusItem(side: Pane, target: FocusTarget): void {
        const rows = Array.from(
            this.dom.querySelectorAll<HTMLElement>(
                `.fw-two-pane-list[data-pane="${side}"] .fw-two-pane-row`
            )
        )
        const row = rows.find(element => element.dataset.id === target.id)
        const selector = target.action
            ? `.fw-two-pane-order[data-action="${target.action}"]`
            : ".fw-two-pane-item"
        row?.querySelector<HTMLButtonElement>(selector)?.focus()
    }

    private updateButtons(): void {
        const add =
            this.dom.querySelector<HTMLButtonElement>(".fw-two-pane-add")
        const remove = this.dom.querySelector<HTMLButtonElement>(
            ".fw-two-pane-remove"
        )
        if (add) {
            add.disabled = !this.getSelectedIds("left").length
        }
        if (remove) {
            remove.disabled = !this.getSelectedIds("right").length
        }
    }

    private notifyChange(): void {
        this.options.onChange?.(this.selected.slice())
    }

    private announce(message: string): void {
        const status = document.getElementById(this.statusId)
        if (status) {
            status.textContent = message
        }
    }
}
