import {escapeText} from "./basic.js"
import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface SortableListItem {
    /** Stable, non-empty identity. It is never interpreted as a selector. */
    id: string
    label: string
    disabled?: boolean
}

export interface SortableListOptions<T extends SortableListItem> {
    dom: HTMLElement
    items: T[]
    /** Trusted HTML only. The default renderer escapes `item.label`. */
    renderItem?: (item: T, index: number) => string
    onAdd?: () => void
    onRemove?: (item: T) => void
    onChange?: (items: T[]) => void
    addLabel?: string
    removeLabel?: string
    label?: string
    disabled?: boolean
}

interface FocusState {
    id: string | null
    action: string | null
    list: boolean
}

interface DropTarget {
    id: string
    position: "before" | "after"
}

interface PointerDragState {
    pointerId: number
    id: string
    handle: HTMLElement
    startX: number
    startY: number
    active: boolean
    target: DropTarget | null
}

interface DragInstance {
    destroy: () => void
}

const instances = new WeakMap<HTMLElement, DragInstance>()
let nextListId = 0

function assertHost(dom: HTMLElement): void {
    if (!(dom instanceof HTMLElement)) {
        throw new TypeError("SortableList requires a DOM host element.")
    }
}

function normalizeItems<T extends SortableListItem>(items: T[]): T[] {
    if (!Array.isArray(items)) {
        throw new TypeError("SortableList items must be an array.")
    }
    const ids = new Set<string>()
    return items.map(item => {
        if (
            !item ||
            typeof item.id !== "string" ||
            item.id.length === 0 ||
            typeof item.label !== "string" ||
            ids.has(item.id)
        ) {
            throw new TypeError(
                "SortableList items require unique, non-empty string IDs and string labels."
            )
        }
        ids.add(item.id)
        return {...item}
    })
}

/**
 * Provider-neutral ordered list with pointer/native drag and keyboard reordering.
 * A new instance on the same host destroys the previous instance first.
 */
export class SortableList<T extends SortableListItem> {
    readonly dom: HTMLElement
    readonly element: HTMLElement

    private readonly options: SortableListOptions<T>
    private readonly listElement: HTMLElement
    private readonly emptyElement: HTMLElement
    private readonly liveElement: HTMLElement
    private readonly instructionsId: string
    private readonly entryElements = new Map<string, HTMLLIElement>()
    private items: T[]
    private disabled: boolean
    private nativeDragId: string | null = null
    private pointerDrag: PointerDragState | null = null
    private destroyed = false

    constructor(options: SortableListOptions<T>) {
        assertHost(options.dom)
        const items = normalizeItems(options.items)
        instances.get(options.dom)?.destroy()
        this.options = {...options}
        this.dom = options.dom
        this.items = items
        this.disabled = Boolean(options.disabled)
        this.instructionsId = `fw-sortable-instructions-${++nextListId}`
        ensureCSS(staticUrl("css/fwtoolkit/sortable_list.css"))

        this.element = document.createElement("div")
        this.element.className = "fw-sortable-list"
        this.element.dataset.disabled = String(this.disabled)
        this.element.innerHTML = `${
            this.options.onAdd
                ? `<div class="fw-sortable-list-toolbar"><button type="button" class="fw-button fw-light" data-sortable-action="add"><i class="fa-solid fa-plus" aria-hidden="true"></i>${escapeText(
                      this.options.addLabel || gettext("Add item")
                  )}</button></div>`
                : ""
        }<p id="${this.instructionsId}" class="fw-sortable-list-instructions">${escapeText(
            gettext(
                "Drag to reorder, use the move up and move down buttons, or press Alt plus Arrow Up or Arrow Down on an item."
            )
        )}</p><ul class="fw-sortable-list-items" tabindex="-1"></ul><p class="fw-sortable-list-empty" hidden>${escapeText(
            gettext("No items to order.")
        )}</p><div class="fw-sortable-list-announcement" role="status" aria-live="polite" aria-atomic="true"></div>`
        this.element.setAttribute(
            "aria-label",
            this.options.label || gettext("Sortable list")
        )
        this.dom.replaceChildren(this.element)
        this.listElement = this.element.querySelector(
            ".fw-sortable-list-items"
        ) as HTMLElement
        this.emptyElement = this.element.querySelector(
            ".fw-sortable-list-empty"
        ) as HTMLElement
        this.liveElement = this.element.querySelector(
            ".fw-sortable-list-announcement"
        ) as HTMLElement
        this.listElement.setAttribute("aria-label", gettext("Items"))
        this.listElement.setAttribute("aria-describedby", this.instructionsId)

        this.element.addEventListener("click", this.handleClick)
        this.element.addEventListener("keydown", this.handleKeydown)
        this.element.addEventListener("pointerdown", this.handlePointerDown)
        this.element.addEventListener("dragstart", this.handleDragStart)
        this.element.addEventListener("dragover", this.handleDragOver)
        this.element.addEventListener("drop", this.handleDrop)
        this.element.addEventListener("dragend", this.handleDragEnd)
        this.renderItems()
        instances.set(this.dom, this)
    }

    /** Return a shallow snapshot; callers cannot reorder the internal array. */
    getValue(): T[] {
        return this.destroyed ? [] : this.items.map(item => ({...item}))
    }

    /** Replace the value without firing `onChange`. Validation is atomic. */
    setValue(items: T[]): void {
        if (this.destroyed) {
            return
        }
        const normalized = normalizeItems(items)
        const focus = this.captureFocus()
        this.items = normalized
        this.renderItems(focus)
    }

    setDisabled(disabled: boolean): void {
        if (this.destroyed) {
            return
        }
        const focus = this.captureFocus()
        this.disabled = Boolean(disabled)
        this.element.dataset.disabled = String(this.disabled)
        this.renderItems(focus)
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.cleanupPointerDrag()
        this.clearDragState()
        this.element.removeEventListener("click", this.handleClick)
        this.element.removeEventListener("keydown", this.handleKeydown)
        this.element.removeEventListener("pointerdown", this.handlePointerDown)
        this.element.removeEventListener("dragstart", this.handleDragStart)
        this.element.removeEventListener("dragover", this.handleDragOver)
        this.element.removeEventListener("drop", this.handleDrop)
        this.element.removeEventListener("dragend", this.handleDragEnd)
        this.element.remove()
        this.entryElements.clear()
        this.items = []
        this.liveElement.textContent = ""
        if (instances.get(this.dom) === this) {
            instances.delete(this.dom)
        }
    }

    private renderItems(focus = this.captureFocus()): void {
        const previousRows = new Map(this.entryElements)
        const rows = this.items.map(item => {
            const row =
                previousRows.get(item.id) || document.createElement("li")
            row.className = "fw-sortable-list-item"
            row.dataset.sortableId = item.id
            row.tabIndex = 0
            this.updateRow(row, item)
            return row
        })
        const fragment = document.createDocumentFragment()
        this.entryElements.clear()
        rows.forEach((row, index) => {
            const item = this.items[index]
            this.entryElements.set(item.id, row)
            fragment.appendChild(row)
        })
        this.listElement.replaceChildren(fragment)
        this.emptyElement.hidden = this.items.length !== 0
        const addButton = this.element.querySelector<HTMLButtonElement>(
            '[data-sortable-action="add"]'
        )
        if (addButton) {
            addButton.disabled = this.disabled
        }
        this.restoreFocus(focus)
    }

    private updateRow(row: HTMLLIElement, item: T): void {
        const index = this.items.findIndex(
            candidate => candidate.id === item.id
        )
        const unavailable = this.disabled || Boolean(item.disabled)
        const name =
            item.label || interpolate(gettext("Item %s"), [String(index + 1)])
        const content = document.createElement("div")
        content.className = "fw-sortable-list-content"
        if (this.options.renderItem) {
            // Explicit trust boundary: unlike the default branch, this HTML is
            // supplied by the host and is never escaped or sanitized here.
            content.innerHTML = this.options.renderItem(item, index)
        } else {
            content.innerHTML = `<span class="fw-sortable-list-label">${escapeText(
                item.label
            )}</span>`
        }

        const controls = document.createElement("div")
        controls.className = "fw-sortable-list-controls"
        controls.innerHTML = `<span class="fw-sortable-list-drag-handle" data-sortable-drag-handle aria-hidden="true" title="${escapeText(
            gettext("Drag to reorder")
        )}"><i class="fa-solid fa-grip-vertical"></i></span><button type="button" class="fw-button fw-light fw-sortable-list-control" data-sortable-action="up" aria-label="${escapeText(
            interpolate(gettext("Move %s up"), [name])
        )}" title="${escapeText(interpolate(gettext("Move %s up"), [name]))}" ${
            unavailable || index === 0 ? "disabled" : ""
        }><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button><button type="button" class="fw-button fw-light fw-sortable-list-control" data-sortable-action="down" aria-label="${escapeText(
            interpolate(gettext("Move %s down"), [name])
        )}" title="${escapeText(
            interpolate(gettext("Move %s down"), [name])
        )}" ${
            unavailable || index === this.items.length - 1 ? "disabled" : ""
        }><i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button>${
            this.options.onRemove
                ? `<button type="button" class="fw-button fw-light fw-sortable-list-control" data-sortable-action="remove" aria-label="${escapeText(
                      this.options.removeLabel ||
                          interpolate(gettext("Remove %s"), [name])
                  )}" title="${escapeText(
                      this.options.removeLabel ||
                          interpolate(gettext("Remove %s"), [name])
                  )}" ${unavailable ? "disabled" : ""}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>`
                : ""
        }`

        row.classList.toggle("fw-disabled", unavailable)
        row.setAttribute("aria-disabled", String(unavailable))
        row.setAttribute("aria-label", name)
        row.setAttribute("aria-describedby", this.instructionsId)
        row.draggable = !unavailable
        row.replaceChildren(content, controls)
    }

    private moveItemTo(id: string, newIndex: number): void {
        if (this.destroyed || this.disabled) {
            return
        }
        const oldIndex = this.items.findIndex(item => item.id === id)
        if (
            oldIndex === -1 ||
            this.items[oldIndex].disabled ||
            newIndex < 0 ||
            newIndex >= this.items.length ||
            newIndex === oldIndex
        ) {
            return
        }
        const focus = this.captureFocus()
        const [item] = this.items.splice(oldIndex, 1)
        this.items.splice(newIndex, 0, item)
        const rows = this.items.map(current => {
            const row = this.entryElements.get(current.id) as HTMLLIElement
            this.updateRow(row, current)
            return row
        })
        const fragment = document.createDocumentFragment()
        rows.forEach(row => fragment.appendChild(row))
        this.listElement.appendChild(fragment)
        this.restoreFocus(focus)
        this.options.onChange?.(this.getValue())
        const index = this.items.findIndex(current => current.id === id)
        if (index !== -1) {
            this.announce(
                interpolate(gettext("%s moved to position %s of %s."), [
                    item.label || gettext("Item"),
                    String(index + 1),
                    String(this.items.length)
                ])
            )
        }
    }

    private readonly handleClick = (event: Event): void => {
        if (this.destroyed || this.disabled) {
            return
        }
        const target = event.target
        if (!(target instanceof Element)) {
            return
        }
        const button = target.closest<HTMLButtonElement>(
            "button[data-sortable-action]"
        )
        if (!button || !this.element.contains(button) || button.disabled) {
            return
        }
        const action = button.dataset.sortableAction
        if (action === "add") {
            this.options.onAdd?.()
            return
        }
        const row = button.closest<HTMLLIElement>(".fw-sortable-list-item")
        const id = row?.dataset.sortableId
        if (!row || id === undefined) {
            return
        }
        const index = this.items.findIndex(item => item.id === id)
        if (index === -1 || this.items[index].disabled) {
            return
        }
        if (action === "up") {
            this.moveItemTo(id, index - 1)
        } else if (action === "down") {
            this.moveItemTo(id, index + 1)
        } else if (action === "remove" && this.options.onRemove) {
            const next =
                this.items[index + 1]?.id || this.items[index - 1]?.id || null
            const [removed] = this.items.splice(index, 1)
            this.renderItems({id: next, action: null, list: false})
            if (!next) {
                this.listElement.focus()
            }
            this.options.onChange?.(this.getValue())
            this.options.onRemove({...removed})
            this.announce(
                interpolate(gettext("%s removed. %s items remain."), [
                    removed.label || gettext("Item"),
                    String(this.items.length)
                ])
            )
        }
    }

    private readonly handleKeydown = (event: Event): void => {
        if (this.destroyed || this.disabled) {
            return
        }
        const keyboard = event as KeyboardEvent
        const row = (keyboard.target as Element | null)?.closest<HTMLLIElement>(
            ".fw-sortable-list-item"
        )
        if (
            !row ||
            !keyboard.altKey ||
            (keyboard.key !== "ArrowUp" && keyboard.key !== "ArrowDown")
        ) {
            return
        }
        const id = row.dataset.sortableId
        if (id === undefined) {
            return
        }
        const index = this.items.findIndex(item => item.id === id)
        if (index === -1 || this.items[index].disabled) {
            return
        }
        keyboard.preventDefault()
        this.moveItemTo(id, index + (keyboard.key === "ArrowUp" ? -1 : 1))
        this.entryElements.get(id)?.focus()
    }

    private readonly handlePointerDown = (event: Event): void => {
        if (this.destroyed || this.disabled) {
            return
        }
        const pointer = event as PointerEvent
        if (pointer.button !== 0) {
            return
        }
        const target = pointer.target
        if (
            !(target instanceof Element) ||
            !target.closest("[data-sortable-drag-handle]")
        ) {
            return
        }
        const handle = target.closest<HTMLElement>(
            "[data-sortable-drag-handle]"
        ) as HTMLElement
        const row = handle.closest<HTMLLIElement>(".fw-sortable-list-item")
        const id = row?.dataset.sortableId
        const item = this.items.find(candidate => candidate.id === id)
        if (!row || !item || item.disabled || this.pointerDrag) {
            return
        }
        pointer.preventDefault()
        row.focus({preventScroll: true})
        this.pointerDrag = {
            pointerId: pointer.pointerId,
            id: item.id,
            handle,
            startX: pointer.clientX,
            startY: pointer.clientY,
            active: false,
            target: null
        }
        try {
            handle.setPointerCapture?.(pointer.pointerId)
        } catch {
            // Synthetic events and older browsers may not support capture.
        }
        document.addEventListener("pointermove", this.handlePointerMove)
        document.addEventListener("pointerup", this.handlePointerUp)
        document.addEventListener("pointercancel", this.handlePointerCancel)
    }

    private readonly handlePointerMove = (event: Event): void => {
        const drag = this.pointerDrag
        if (!drag || this.destroyed) {
            return
        }
        const pointer = event as PointerEvent
        if (pointer.pointerId !== drag.pointerId) {
            return
        }
        if (
            !drag.active &&
            Math.hypot(
                pointer.clientX - drag.startX,
                pointer.clientY - drag.startY
            ) < 5
        ) {
            return
        }
        event.preventDefault()
        drag.active = true
        this.element.classList.add("fw-sortable-list-dragging")
        this.entryElements
            .get(drag.id)
            ?.classList.add("fw-sortable-list-item-dragging")
        drag.target = this.dropTargetAt(pointer.clientY, drag.id)
        this.showDropTarget(drag.target)
    }

    private readonly handlePointerUp = (event: Event): void => {
        const drag = this.pointerDrag
        if (!drag || (event as PointerEvent).pointerId !== drag.pointerId) {
            return
        }
        event.preventDefault()
        const target = drag.target
        const active = drag.active
        this.cleanupPointerDrag()
        if (active && target) {
            this.moveToDropTarget(drag.id, target)
        }
        this.entryElements.get(drag.id)?.focus({preventScroll: true})
    }

    private readonly handlePointerCancel = (event: Event): void => {
        if (
            this.pointerDrag &&
            (event as PointerEvent).pointerId === this.pointerDrag.pointerId
        ) {
            this.cleanupPointerDrag()
        }
    }

    private cleanupPointerDrag(): void {
        const drag = this.pointerDrag
        if (!drag) {
            return
        }
        document.removeEventListener("pointermove", this.handlePointerMove)
        document.removeEventListener("pointerup", this.handlePointerUp)
        document.removeEventListener("pointercancel", this.handlePointerCancel)
        try {
            if (drag.handle.hasPointerCapture?.(drag.pointerId)) {
                drag.handle.releasePointerCapture(drag.pointerId)
            }
        } catch {
            // Capture may already have been released by the browser.
        }
        this.pointerDrag = null
        this.element.classList.remove("fw-sortable-list-dragging")
        this.entryElements
            .get(drag.id)
            ?.classList.remove("fw-sortable-list-item-dragging")
        this.clearDropIndicator()
    }

    private readonly handleDragStart = (event: Event): void => {
        if (this.destroyed || this.disabled || this.pointerDrag) {
            event.preventDefault()
            return
        }
        const drag = event as DragEvent
        const target = drag.target
        if (!(target instanceof Element)) {
            return
        }
        const row = target.closest<HTMLLIElement>(".fw-sortable-list-item")
        const id = row?.dataset.sortableId
        const item = this.items.find(candidate => candidate.id === id)
        if (!row || !item || item.disabled) {
            drag.preventDefault()
            return
        }
        this.nativeDragId = item.id
        row.classList.add("fw-sortable-list-item-dragging")
        drag.dataTransfer?.setData("text/plain", "")
        if (drag.dataTransfer) {
            drag.dataTransfer.effectAllowed = "move"
        }
    }

    private readonly handleDragOver = (event: Event): void => {
        if (this.destroyed || this.disabled || !this.nativeDragId) {
            return
        }
        const drag = event as DragEvent
        const target = drag.target
        if (!(target instanceof Element)) {
            return
        }
        const row = target.closest<HTMLLIElement>(".fw-sortable-list-item")
        if (!row || !this.element.contains(row)) {
            return
        }
        const id = row.dataset.sortableId
        const item = this.items.find(candidate => candidate.id === id)
        if (!item || item.disabled || id === this.nativeDragId) {
            return
        }
        event.preventDefault()
        if (drag.dataTransfer) {
            drag.dataTransfer.dropEffect = "move"
        }
        this.showDropTarget(this.positionFromPointer(row, drag.clientY))
    }

    private readonly handleDrop = (event: Event): void => {
        if (this.destroyed || this.disabled || !this.nativeDragId) {
            return
        }
        const drag = event as DragEvent
        const target = drag.target
        if (!(target instanceof Element)) {
            return
        }
        const row = target.closest<HTMLLIElement>(".fw-sortable-list-item")
        if (!row || !this.element.contains(row)) {
            return
        }
        const item = this.items.find(
            candidate => candidate.id === row.dataset.sortableId
        )
        if (!item || item.disabled) {
            return
        }
        event.preventDefault()
        const dropTarget = this.positionFromPointer(row, drag.clientY)
        const id = this.nativeDragId
        this.clearDragState()
        this.moveToDropTarget(id, dropTarget)
        this.entryElements.get(id)?.focus({preventScroll: true})
    }

    private readonly handleDragEnd = (): void => {
        this.clearDragState()
    }

    private clearDragState(): void {
        this.nativeDragId = null
        this.element.classList.remove("fw-sortable-list-dragging")
        this.entryElements.forEach(row =>
            row.classList.remove("fw-sortable-list-item-dragging")
        )
        this.clearDropIndicator()
    }

    private dropTargetAt(
        clientY: number,
        draggingId: string
    ): DropTarget | null {
        const rows = Array.from(
            this.listElement.querySelectorAll<HTMLLIElement>(
                ".fw-sortable-list-item"
            )
        ).filter(row => {
            const item = this.items.find(
                candidate => candidate.id === row.dataset.sortableId
            )
            return item && !item.disabled && item.id !== draggingId
        })
        if (!rows.length) {
            return null
        }
        const row =
            rows.find(candidate => clientY < this.midpoint(candidate)) ||
            rows[rows.length - 1]
        const id = row.dataset.sortableId as string
        return {id, position: this.positionFromPointer(row, clientY).position}
    }

    private positionFromPointer(
        row: HTMLLIElement,
        clientY: number
    ): DropTarget {
        return {
            id: row.dataset.sortableId as string,
            position: clientY < this.midpoint(row) ? "before" : "after"
        }
    }

    private midpoint(row: HTMLElement): number {
        const rect = row.getBoundingClientRect()
        return rect.top + rect.height / 2
    }

    private showDropTarget(target: DropTarget | null): void {
        this.clearDropIndicator()
        if (!target) {
            return
        }
        this.entryElements
            .get(target.id)
            ?.setAttribute("data-drop-position", target.position)
    }

    private clearDropIndicator(): void {
        this.entryElements.forEach(row =>
            row.removeAttribute("data-drop-position")
        )
    }

    private moveToDropTarget(id: string, target: DropTarget): void {
        const oldIndex = this.items.findIndex(item => item.id === id)
        const targetIndex = this.items.findIndex(item => item.id === target.id)
        if (oldIndex === -1 || targetIndex === -1) {
            return
        }
        let newIndex = targetIndex + (target.position === "after" ? 1 : 0)
        if (oldIndex < newIndex) {
            newIndex--
        }
        this.moveItemTo(id, newIndex)
    }

    private captureFocus(): FocusState | null {
        const active = document.activeElement
        if (
            !(active instanceof HTMLElement) ||
            !this.element.contains(active)
        ) {
            return null
        }
        if (active === this.listElement) {
            return {id: null, action: null, list: true}
        }
        const row = active.closest<HTMLLIElement>(".fw-sortable-list-item")
        if (!row) {
            return null
        }
        return {
            id: row.dataset.sortableId ?? null,
            action:
                active.closest<HTMLButtonElement>(
                    "button[data-sortable-action]"
                )?.dataset.sortableAction ?? null,
            list: false
        }
    }

    private restoreFocus(focus: FocusState | null): void {
        if (!focus || this.destroyed) {
            return
        }
        if (focus.list) {
            this.listElement.focus({preventScroll: true})
            return
        }
        const row = focus.id ? this.entryElements.get(focus.id) : undefined
        const control = row?.querySelector<HTMLButtonElement>(
            `button[data-sortable-action="${focus.action || ""}"]`
        )
        if (control && !control.disabled) {
            control.focus({preventScroll: true})
        } else if (row) {
            row.focus({preventScroll: true})
        } else {
            this.listElement.focus({preventScroll: true})
        }
    }

    private announce(message: string): void {
        if (!this.destroyed) {
            this.liveElement.textContent = message
        }
    }
}
