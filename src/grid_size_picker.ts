import {escapeText} from "./basic.js"
import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface GridSize {
    rows: number
    columns: number
}

export interface GridSizePickerOptions {
    dom: HTMLElement
    value?: GridSize
    maxRows?: number
    maxColumns?: number
    label?: string
    /** Hidden form fields use `${name}[rows]` and `${name}[columns]`. */
    name?: string
    rowName?: string
    columnName?: string
    disabled?: boolean
    onChange?: (value: GridSize) => void
}

let gridSizePickerIdCounter = 0

const copySize = (value: GridSize): GridSize => ({
    rows: value.rows,
    columns: value.columns
})

const normalizeLimit = (value: number): number =>
    Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1

const normalizeSize = (value: GridSize): GridSize => ({
    rows: Number.isFinite(value.rows) ? Math.max(1, Math.floor(value.rows)) : 1,
    columns: Number.isFinite(value.columns)
        ? Math.max(1, Math.floor(value.columns))
        : 1
})

export class GridSizePicker {
    readonly element: HTMLElement

    private readonly id: string
    private readonly maxRows: number
    private readonly maxColumns: number
    private readonly cells: HTMLButtonElement[]
    private readonly rowInput: HTMLInputElement
    private readonly columnInput: HTMLInputElement
    private readonly statusElement: HTMLElement
    private readonly options: GridSizePickerOptions
    private readonly listenerController = new AbortController()
    private value: GridSize
    private focusedIndex: number
    private disabled: boolean
    private destroyed = false

    constructor(options: GridSizePickerOptions) {
        ensureCSS(staticUrl("css/fwtoolkit/grid_size_picker.css"))
        this.options = options
        this.id = `fw-grid-size-picker-${++gridSizePickerIdCounter}`
        this.maxRows = normalizeLimit(options.maxRows ?? 4)
        this.maxColumns = normalizeLimit(options.maxColumns ?? 4)
        const initial = normalizeSize(options.value ?? {rows: 1, columns: 1})
        this.value = this.clamp(initial)
        this.focusedIndex = this.indexOf(this.value)
        this.disabled = !!options.disabled

        const label = options.label || gettext("Grid size")
        const rowName = options.rowName ?? "grid_rows"
        const columnName = options.columnName ?? "grid_columns"
        const fieldName = options.name
        const effectiveRowName = fieldName ? `${fieldName}[rows]` : rowName
        const effectiveColumnName = fieldName
            ? `${fieldName}[columns]`
            : columnName
        const rows = Array.from({length: this.maxRows}, (_, rowIndex) => {
            const cells = Array.from(
                {length: this.maxColumns},
                (_, columnIndex) => {
                    const rowsCount = rowIndex + 1
                    const columnsCount = columnIndex + 1
                    const description = this.describe(rowsCount, columnsCount)
                    return `
                        <button
                            id="${this.id}-cell-${rowIndex}-${columnIndex}"
                            class="fw-grid-size-picker-cell"
                            type="button"
                            role="gridcell"
                            aria-rowindex="${rowsCount}"
                            aria-colindex="${columnsCount}"
                            aria-label="${escapeText(description)}"
                            title="${escapeText(description)}"
                        >${rowsCount} × ${columnsCount}</button>`
                }
            ).join("")
            return `<div class="fw-grid-size-picker-row" role="row" aria-rowindex="${rowIndex + 1}">${cells}</div>`
        }).join("")

        this.element = document.createElement("section")
        this.element.className = "fw-grid-size-picker"
        this.element.innerHTML = `
            <span id="${this.id}-label" class="fw-grid-size-picker-label">${escapeText(label)}</span>
            <div
                class="fw-grid-size-picker-grid"
                role="grid"
                aria-labelledby="${this.id}-label"
                aria-describedby="${this.id}-status"
                aria-rowcount="${this.maxRows}"
                aria-colcount="${this.maxColumns}"
                style="--fw-grid-size-columns: ${this.maxColumns}"
            >${rows}</div>
            <input class="fw-grid-size-picker-input" type="hidden" name="${escapeText(effectiveRowName)}" />
            <input class="fw-grid-size-picker-input" type="hidden" name="${escapeText(effectiveColumnName)}" />
            <p id="${this.id}-status" class="fw-grid-size-picker-visually-hidden" role="status" aria-live="polite" aria-atomic="true"></p>
        `
        options.dom.replaceChildren(this.element)
        this.cells = Array.from(
            this.element.querySelectorAll<HTMLButtonElement>(
                ".fw-grid-size-picker-cell"
            )
        )
        const inputs = this.element.querySelectorAll<HTMLInputElement>(
            ".fw-grid-size-picker-input"
        )
        this.rowInput = inputs[0]
        this.columnInput = inputs[1]
        this.statusElement =
            this.element.querySelector<HTMLElement>('[role="status"]')!

        const grid = this.element.querySelector<HTMLElement>(
            ".fw-grid-size-picker-grid"
        )!
        const signal = this.listenerController.signal
        grid.addEventListener("keydown", event => this.handleKeydown(event), {
            signal
        })
        grid.addEventListener(
            "click",
            event => {
                const cell = (
                    event.target as Element
                ).closest<HTMLButtonElement>(".fw-grid-size-picker-cell")
                if (cell && grid.contains(cell)) {
                    this.choose(this.cells.indexOf(cell))
                }
            },
            {signal}
        )
        grid.addEventListener(
            "focusin",
            event => {
                const cell = (
                    event.target as Element
                ).closest<HTMLButtonElement>(".fw-grid-size-picker-cell")
                if (cell && grid.contains(cell)) {
                    this.setFocusedIndex(this.cells.indexOf(cell), false)
                }
            },
            {signal}
        )
        this.updateSelection()
    }

    getValue(): GridSize {
        return copySize(this.value)
    }

    setValue(value: GridSize): void {
        if (this.destroyed) {
            return
        }
        this.value = this.clamp(normalizeSize(value))
        this.focusedIndex = this.indexOf(this.value)
        this.updateSelection()
    }

    setDisabled(disabled: boolean): void {
        if (this.destroyed) {
            return
        }
        this.disabled = disabled
        this.element.classList.toggle("fw-grid-size-picker-disabled", disabled)
        const grid = this.element.querySelector<HTMLElement>(
            ".fw-grid-size-picker-grid"
        )!
        grid.setAttribute("aria-disabled", String(disabled))
        this.cells.forEach(cell => {
            cell.disabled = disabled
        })
        this.rowInput.disabled = disabled
        this.columnInput.disabled = disabled
    }

    focus(): void {
        if (!this.destroyed && !this.disabled) {
            this.cells[this.focusedIndex]?.focus()
        }
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.listenerController.abort()
        this.element.remove()
    }

    private clamp(value: GridSize): GridSize {
        return {
            rows: Math.min(this.maxRows, value.rows),
            columns: Math.min(this.maxColumns, value.columns)
        }
    }

    private describe(rows: number, columns: number): string {
        if (rows === 1 && columns === 1) {
            return gettext("1 row by 1 column")
        }
        if (rows === 1) {
            return interpolate(gettext("1 row by %s columns"), [columns])
        }
        if (columns === 1) {
            return interpolate(gettext("%s rows by 1 column"), [rows])
        }
        return interpolate(gettext("%s rows by %s columns"), [rows, columns])
    }

    private indexOf(value: GridSize): number {
        return (value.rows - 1) * this.maxColumns + value.columns - 1
    }

    private handleKeydown(event: KeyboardEvent): void {
        if (this.disabled || this.destroyed) {
            return
        }
        const target = event.target as Element
        const cell = target.closest<HTMLButtonElement>(
            ".fw-grid-size-picker-cell"
        )
        if (!cell) {
            return
        }
        const index = this.cells.indexOf(cell)
        if (index < 0) {
            return
        }
        const row = Math.floor(index / this.maxColumns)
        const rowStart = row * this.maxColumns
        let nextIndex: number
        switch (event.key) {
            case "ArrowLeft":
                nextIndex = Math.max(rowStart, index - 1)
                break
            case "ArrowRight":
                nextIndex = Math.min(rowStart + this.maxColumns - 1, index + 1)
                break
            case "ArrowUp":
                nextIndex = Math.max(0, index - this.maxColumns)
                break
            case "ArrowDown":
                nextIndex = Math.min(
                    this.cells.length - 1,
                    index + this.maxColumns
                )
                break
            case "Home":
                nextIndex =
                    event.ctrlKey || event.metaKey ? 0 : row * this.maxColumns
                break
            case "End":
                nextIndex =
                    event.ctrlKey || event.metaKey
                        ? this.cells.length - 1
                        : row * this.maxColumns + this.maxColumns - 1
                break
            case "Enter":
            case " ":
                event.preventDefault()
                this.choose(index)
                return
            case "Escape":
                this.setFocusedIndex(this.indexOf(this.value))
                return
            default:
                return
        }
        event.preventDefault()
        this.setFocusedIndex(nextIndex)
    }

    private setFocusedIndex(index: number, moveFocus = true): void {
        this.focusedIndex = index
        this.cells.forEach((cell, cellIndex) => {
            cell.tabIndex = cellIndex === index ? 0 : -1
        })
        if (moveFocus) {
            this.cells[index]?.focus()
        }
    }

    private choose(index: number): void {
        if (
            this.disabled ||
            this.destroyed ||
            index < 0 ||
            index >= this.cells.length
        ) {
            return
        }
        this.value = {
            rows: Math.floor(index / this.maxColumns) + 1,
            columns: (index % this.maxColumns) + 1
        }
        this.focusedIndex = index
        this.updateSelection()
        this.options.onChange?.(this.getValue())
    }

    private updateSelection(): void {
        if (this.destroyed) {
            return
        }
        const selectedIndex = this.indexOf(this.value)
        this.cells.forEach((cell, index) => {
            const selected = index === selectedIndex
            cell.classList.toggle("fw-grid-size-picker-selected", selected)
            cell.setAttribute("aria-selected", String(selected))
            cell.tabIndex = index === this.focusedIndex ? 0 : -1
            cell.disabled = this.disabled
        })
        this.rowInput.value = String(this.value.rows)
        this.columnInput.value = String(this.value.columns)
        this.statusElement.textContent = this.describe(
            this.value.rows,
            this.value.columns
        )
        const grid = this.element.querySelector<HTMLElement>(
            ".fw-grid-size-picker-grid"
        )!
        grid.setAttribute("aria-disabled", String(this.disabled))
        this.element.classList.toggle(
            "fw-grid-size-picker-disabled",
            this.disabled
        )
        this.rowInput.disabled = this.disabled
        this.columnInput.disabled = this.disabled
    }
}
