import {keyName} from "w3c-keyname"
import {DataTable} from "simple-datatables"

import {whenReady} from "../basic.js"
import {gettext} from "../settings.js"
import {ContentMenuInit} from "../content_menu.js"
import {DatatableBulk} from "../datatable_bulk.js"
import {SortControl} from "./sort_control.js"

export interface OverviewDataTableOptions {
    /** Container element that will hold the table. */
    dom: HTMLElement
    /** Column definitions in simple-datatables format. */
    columns: Record<string, unknown>[]
    /** Table data in simple-datatables format. */
    data: Record<string, unknown>[] | unknown[][]
    /** Index of the hidden id column. Default: 0. */
    idColumn?: number
    /** Index of the boolean checkbox column. Default: 1. */
    checkboxColumn?: number
    /** Optional bulk-action menu. If provided, a bulk checkbox/dropdown is rendered. */
    bulkMenu?: ContentMenuInit
    /** Optional page object passed to the bulk menu's action callbacks. Defaults to an internal page object with `dom` and `getSelected`. */
    bulkMenuPage?: Record<string, unknown>
    /** Extra CSS classes for the table element. */
    classes?: string[]
    /** Vertical scrolling height, e.g. "calc(100vh - 200px)". */
    scrollY?: string | false
    /** Enable the built-in search field. */
    searchable?: boolean
    /** `tabindex` attribute for the table element. */
    tabIndex?: number
    /** Custom simple-datatables template function. */
    template?: (
        options: {classes: Record<string, string>; scrollY: string},
        dom: HTMLElement
    ) => string
    /** Explicit table headings. If omitted, headings are inferred from column definitions. */
    headings?: string[]
    /**
     * A curated list of sortable columns for the mobile "Sorting" control.
     *
     * When given, it replaces the automatically derived list. Each entry
     * names the data column to sort by and the label to show.
     */
    sortOptions?: {column: number; label: string; dir?: "asc" | "desc"}[]
    /**
     * Session storage key for the chosen sort option.
     *
     * When set, the selected column and direction survive a rebuild of the
     * table (the hosts re-create the table whenever their data changes) and
     * are re-applied on init.
     */
    sortStorageKey?: string
    /**
     * The column the table is sorted by initially.
     *
     * Defaults to the first sortable column.
     */
    initialSort?: {column: number; dir: "asc" | "desc"}
    /** Localisable labels. */
    labels?: {
        noRows?: string
        noResults?: string
        placeholder?: string
        searchTitle?: string
    }
    /** Extract an id from a data row. Defaults to reading the id column cell. */
    getId?: (row: {cells: {data: unknown; text?: string}[]}) => unknown
    /** Called when the user presses Enter on a row. */
    onEnter?: (
        row: {cells: {data: unknown; text?: string}[]},
        event: KeyboardEvent
    ) => void
    /** Called when the user presses Delete on a row. */
    onDelete?: (
        row: {cells: {data: unknown; text?: string}[]},
        event: KeyboardEvent
    ) => void
    /** Called whenever the checkbox selection changes. */
    onSelectionChange?: (selected: unknown[]) => void
    /** Optional rowRender hook. */
    rowRender?: (
        row: {cells: {data: unknown; text?: string}[]},
        tr: unknown,
        index: number
    ) => void
    /** Optional tableRender hook. */
    tableRender?: (data: unknown, table: unknown, type: string) => void
}

let idCounter = 0

export class OverviewDataTable {
    options: OverviewDataTableOptions
    dom: HTMLElement
    table: DataTable | undefined
    dtBulk: DatatableBulk | undefined
    lastSort: {column: number; dir: "asc" | "desc"}
    id: string
    sortSelect: HTMLSelectElement | undefined
    /** The mobile sorting control. */
    sortControl: SortControl | undefined

    constructor(options: OverviewDataTableOptions) {
        this.options = options
        this.dom = options.dom
        this.lastSort = options.initialSort
            ? {...options.initialSort}
            : {column: 0, dir: "asc"}
        this.id = `fw-overview-dt-${++idCounter}`
    }

    init(): void {
        const tableEl = document.createElement("table")
        tableEl.classList.add("fw-data-table")
        if (this.options.classes) {
            this.options.classes.forEach(cls => tableEl.classList.add(cls))
        }
        this.dom.appendChild(tableEl)

        const dtOptions: Record<string, unknown> = {
            paging: false,
            searchable: this.options.searchable ?? false,
            scrollY: this.options.scrollY || "",
            rowNavigation: true,
            rowSelectionKeys: ["Enter", "Delete", " "],
            labels: {
                noRows:
                    this.options.labels?.noRows || gettext("No entries found"),
                noResults:
                    this.options.labels?.noResults ||
                    gettext("No results match your search query"),
                placeholder:
                    this.options.labels?.placeholder || gettext("Search..."),
                searchTitle:
                    this.options.labels?.searchTitle ||
                    gettext("Search within table")
            },
            data: {
                headings: this.getHeadings(),
                data: this.options.data
            },
            columns: this.prepareColumns(),
            rowRender: (row: unknown, tr: unknown, index: number) => {
                this.renderCheckboxCell(
                    row as {cells: {data: unknown; text?: string}[]},
                    tr,
                    index
                )
                if (this.options.rowRender) {
                    this.options.rowRender(
                        row as {cells: {data: unknown; text?: string}[]},
                        tr,
                        index
                    )
                }
            },
            tableRender: (data: unknown, table: unknown, type: string) => {
                if (this.options.tableRender) {
                    this.options.tableRender(data, table, type)
                }
            },
            template: this.options.template
                ? (
                      options: {
                          classes: Record<string, string>
                          scrollY: string
                      },
                      dom: HTMLElement
                  ) => this.options.template!(options, dom)
                : (
                      options: {
                          classes: Record<string, string>
                          scrollY: string
                      },
                      dom: HTMLElement
                  ) => this.template(options, dom)
        }
        if (this.options.tabIndex !== undefined) {
            dtOptions.tabIndex = this.options.tabIndex
        }
        this.table = new DataTable(
            tableEl,
            dtOptions as unknown as Record<string, unknown>
        )

        this.table.on("datatable.sort", (column, dir) => {
            this.lastSort = {column, dir}
            this.syncSortControl(column, dir)
        })

        this.table.on("datatable.selectrow", (rowIndex, event) => {
            this.onSelectRow(rowIndex, event as KeyboardEvent)
        })

        if (this.options.bulkMenu) {
            const bulkPage = this.options.bulkMenuPage || {
                dom: this.dom,
                getSelected: () => this.getSelected()
            }
            this.dtBulk = new DatatableBulk(
                bulkPage as {dom: HTMLElement; getSelected: () => unknown[]},
                this.options.bulkMenu,
                this.options.checkboxColumn ?? 1,
                () => {
                    if (this.options.onSelectionChange) {
                        this.options.onSelectionChange(this.getSelected())
                    }
                }
            )
            this.dtBulk.init(this.table)
            // simple-datatables rebuilds its header rows on every render, so
            // the bulk control is (re)inserted after each one.
            this.insertBulkHeader()
            this.table.on("datatable.update", () => this.insertBulkHeader())
            this.table.on("datatable.sort", () => this.insertBulkHeader())
            this.table.on("datatable.refresh", () => this.insertBulkHeader())
            // simple-datatables writes its header after init and can add an
            // extra empty header row later. Re-assert the placement whenever
            // the table head changes, coalescing bursts into one pass.
            if (typeof MutationObserver !== "undefined") {
                const thead = this.table.dom.querySelector("thead")
                if (thead) {
                    let scheduled = false
                    const observer = new MutationObserver(() => {
                        if (scheduled) {
                            return
                        }
                        scheduled = true
                        queueMicrotask(() => {
                            scheduled = false
                            const labelRow = Array.from(
                                thead.querySelectorAll("tr")
                            ).find(row =>
                                row.querySelector(".datatable-sorter")
                            )
                            const bulkTh = thead
                                .querySelector(".dt-bulk")
                                ?.closest("th")
                            if (!labelRow) {
                                return
                            }
                            if (!bulkTh || !labelRow.contains(bulkTh)) {
                                this.insertBulkHeader()
                            }
                        })
                    })
                    observer.observe(thead, {childList: true, subtree: true})
                }
            }
        } else {
            // Without a bulk menu we still need clicks on row checkboxes to work.
            this.bindRowCheckboxClick()
        }

        whenReady().then(() => {
            this.applyLastSort()
        })

        this.initSortControl()
    }

    /**
     * The sortable data columns, in table order.
     *
     * The `columns` definitions follow the simple-datatables model: every
     * definition names the data columns it applies to (`select` may be a list)
     * and the settings it applies to them. A data column is sortable unless
     * some definition marks it unsortable, and it is hidden when a
     * definition hides it. The label comes from the heading of that data
     * column, not from the position of the definition in the array.
     */
    getSortableColumns(): {column: number; label: string}[] {
        const headings = this.getHeadings()
        const notSortable = new Set<number>()
        const hidden = new Set<number>()
        const labels = new Map<number, string>()
        let maxIndex = -1
        ;(this.options.columns || []).forEach(col => {
            const select = col.select
            const indexes = Array.isArray(select) ? select : [select]
            indexes.forEach(index => {
                if (typeof index !== "number") {
                    return
                }
                maxIndex = Math.max(maxIndex, index)
                if (col.sortable === false) {
                    notSortable.add(index)
                }
                if (col.hidden) {
                    hidden.add(index)
                }
                const label = col.title || col.name
                if (label && !labels.has(index)) {
                    labels.set(index, String(label))
                }
            })
        })
        const count = Math.max(maxIndex + 1, headings.length)
        const sortable: {column: number; label: string}[] = []
        for (let index = 0; index < count; index++) {
            if (notSortable.has(index) || hidden.has(index)) {
                continue
            }
            sortable.push({
                column: index,
                label: labels.get(index) || headings[index] || ""
            })
        }
        return sortable
    }

    /**
     * Design 5: on narrow viewports the column headers don't fit, so sorting
     * is offered through a "Sorting" select listing every sortable column in
     * both directions. The control is hidden on wide viewports via CSS.
     */
    initSortControl(): void {
        if (!this.table) {
            return
        }
        const sortableColumns = this.options.sortOptions
            ? this.options.sortOptions.map(option => ({
                  column: option.column,
                  label: option.label
              }))
            : this.getSortableColumns()
        if (!sortableColumns.length) {
            return
        }
        // The table keeps the sort order the host configured (usually the
        // hidden id column); the control only takes over once the user picks
        // an option or a stored preference is restored.
        const wrapper = this.dom.querySelector(".datatable-wrapper")
        if (!wrapper) {
            return
        }
        this.sortControl = new SortControl({
            id: `${this.id}-sort`,
            options: sortableColumns,
            value: this.lastSort,
            storageKey: this.options.sortStorageKey,
            onChange: value => {
                this.lastSort = value
                this.table?.columns.sort(value.column, value.dir)
            }
        })
        const top = wrapper.querySelector(`.datatable-top`)
        if (top) {
            top.appendChild(this.sortControl.element)
        } else {
            wrapper.insertBefore(this.sortControl.element, wrapper.firstChild)
        }
        this.sortSelect = this.sortControl.select
        this.restoreSortOption()
        this.syncSortControl(this.lastSort.column, this.lastSort.dir)
    }

    /** Re-apply a previously chosen sort option. */
    restoreSortOption(): void {
        const key = this.options.sortStorageKey
        if (!key) {
            return
        }
        let stored: {column: number; dir: "asc" | "desc"} | null
        try {
            const raw = sessionStorage.getItem(key)
            stored = raw ? JSON.parse(raw) : null
        } catch {
            stored = null
        }
        if (!stored || typeof stored.column !== "number") {
            return
        }
        const available = this.sortableColumnIndexes()
        if (!available.includes(stored.column)) {
            return
        }
        this.lastSort = {
            column: stored.column,
            dir: stored.dir === "desc" ? "desc" : "asc"
        }
        this.sortControl?.setValue(this.lastSort)
        this.table?.columns.sort(this.lastSort.column, this.lastSort.dir)
    }

    /** The data columns the sort control offers. */
    sortableColumnIndexes(): number[] {
        if (this.options.sortOptions) {
            return this.options.sortOptions.map(option => option.column)
        }
        return this.getSortableColumns().map(option => option.column)
    }

    syncSortControl(column: number, dir: string): void {
        if (!this.sortSelect) {
            return
        }
        const value = `${column}:${dir}`
        if (
            Array.from(this.sortSelect.options).some(
                option => option.value === value
            )
        ) {
            this.sortSelect.value = value
        }
    }

    insertBulkHeader(): void {
        if (!this.table || !this.dtBulk) {
            return
        }
        // With `scrollY` set, simple-datatables splits the table into a
        // header-only table inside `.datatable-headercontainer` and a body
        // table inside `.datatable-container`. The bulk control belongs in
        // the (visible, sticky) header table. Fall back to the single thead
        // for tables without a fixed header.
        // `this.table.dom` is the <table> itself; the wrapper lives in the
        // host element we were given.
        const wrapper = this.dom.querySelector(".datatable-wrapper")
        const headerTable = wrapper?.querySelector(
            ".datatable-headercontainer table"
        )
        const scopes: ParentNode[] = headerTable
            ? [headerTable]
            : Array.from(this.dom.querySelectorAll("table")).slice(0, 1)
        const thead = scopes
            .map(scope => scope.querySelector("thead"))
            .find(thead => !!thead?.querySelector(".datatable-sorter"))
        if (!thead) {
            return
        }
        thead.querySelectorAll(".dt-bulk").forEach(el => el.remove())

        const visibleIndex = this.checkboxVisibleIndex()
        const rows = Array.from(thead.querySelectorAll("tr"))
        const labelRow =
            rows.find(row => row.querySelector(".datatable-sorter")) || rows[0]
        rows.forEach(row => {
            if (row !== labelRow && !row.textContent?.trim().length) {
                row.remove()
            }
        })
        const cells = Array.from(labelRow.children).filter(th => {
            const el = th as HTMLTableCellElement
            return (
                !el.hidden &&
                !th.hasAttribute("hidden") &&
                el.style.display !== "none"
            )
        })
        const th = cells[visibleIndex] as HTMLElement | undefined
        if (!th) {
            return
        }
        th.innerHTML = this.dtBulk.getHTML()
        th.removeAttribute("data-sortable")
    }

    getHeadings(): string[] {
        if (this.options.headings) {
            return this.options.headings
        }
        if (!this.options.columns) {
            return []
        }
        return this.options.columns.map(col =>
            String(col.title || col.name || "")
        )
    }

    prepareColumns(): Record<string, unknown>[] {
        const checkboxColumn = this.options.checkboxColumn ?? 1
        const columns = this.options.columns ? [...this.options.columns] : []
        const existing = columns.find(col => {
            const select = col.select
            return (
                select === checkboxColumn ||
                (Array.isArray(select) && select.includes(checkboxColumn))
            )
        })
        if (existing) {
            existing.sortable = false
            if (!existing.type) {
                existing.type = "boolean"
            }
        } else {
            columns.push({
                select: checkboxColumn,
                sortable: false,
                type: "boolean"
            })
        }
        return columns
    }

    checkboxVisibleIndex(): number {
        const checkboxColumn = this.options.checkboxColumn ?? 1
        if (!this.options.columns) {
            return checkboxColumn
        }
        const hiddenColumns = new Set<number>()
        this.options.columns.forEach(col => {
            if (!col.hidden) {
                return
            }
            const select = col.select
            if (typeof select === "number") {
                hiddenColumns.add(select)
            } else if (Array.isArray(select)) {
                select.forEach(index => hiddenColumns.add(index as number))
            }
        })
        return this.options.columns.filter(col => {
            const select = col.select
            return (
                typeof select === "number" &&
                select < checkboxColumn &&
                !hiddenColumns.has(select)
            )
        }).length
    }

    renderCheckboxCell(
        row: {cells: {data: unknown; text?: string}[]},
        tr: unknown,
        index: number
    ): void {
        const checkboxColumn = this.options.checkboxColumn ?? 1
        const idColumn = this.options.idColumn ?? 0
        const id = String(row.cells[idColumn].text ?? row.cells[idColumn].data)
        const cell = row.cells[checkboxColumn]
        const checked = cell.data === true || cell.text === "true"
        const inputId = `${this.id}-row-${index}`
        const visibleIndex = this.checkboxVisibleIndex()
        const trNode = tr as {
            childNodes: {childNodes: Record<string, unknown>[]}[]
        }
        trNode.childNodes[visibleIndex].childNodes = [
            {
                nodeName: "input",
                attributes: {
                    type: "checkbox",
                    class: "entry-select fw-check",
                    "data-id": id,
                    id: inputId,
                    ...(checked ? {checked: ""} : {})
                }
            },
            {
                nodeName: "label",
                attributes: {
                    for: inputId
                }
            }
        ]
    }

    template(
        options: {classes: Record<string, string>; scrollY: string},
        dom: HTMLElement
    ): string {
        const searchHtml = this.options.searchable
            ? `<div class='${options.classes.top}'>
                <div class='${options.classes.search}'>
                    <input class='${options.classes.input}' placeholder='${gettext("Search...")}' type='search' title='${gettext("Search within table")}'${dom.id ? ` aria-controls="${dom.id}"` : ""}>
                </div>
            </div>`
            : ""
        return `${searchHtml}<div class='${options.classes.container}' style='height: ${options.scrollY}; overflow-Y: auto;'></div>`
    }

    onSelectRow(rowIndex: number, event: KeyboardEvent): void {
        if (!this.table) {
            return
        }
        const name = keyName(event)
        const row = this.table.data.data[rowIndex]
        if (!row) {
            return
        }

        if (name === "Enter" && this.options.onEnter) {
            event.preventDefault()
            this.options.onEnter(row, event)
        } else if (name === "Delete" && this.options.onDelete) {
            event.preventDefault()
            this.options.onDelete(row, event)
        } else if (name === " ") {
            event.preventDefault()
            this.toggleRowCheckbox(rowIndex)
        }
    }

    toggleRowCheckbox(rowIndex: number): void {
        if (!this.table) {
            return
        }
        const checkboxColumn = this.options.checkboxColumn ?? 1
        const cell = this.table.data.data[rowIndex].cells[checkboxColumn]
        if (!cell) {
            return
        }
        cell.data = !cell.data
        cell.text = String(cell.data)
        this.table.update()
        this.notifySelectionChange()
    }

    notifySelectionChange(): void {
        if (this.options.onSelectionChange) {
            this.options.onSelectionChange(this.getSelected())
        }
    }

    bindRowCheckboxClick(): void {
        if (!this.table) {
            return
        }
        this.table.dom.addEventListener("click", event => {
            const target = event.target as Element
            if (
                target.matches(".entry-select + label, .entry-select + label *")
            ) {
                event.preventDefault()
                event.stopPropagation()
                const tr = target.closest("tr")
                if (tr && tr.dataset.index !== undefined) {
                    this.toggleRowCheckbox(parseInt(tr.dataset.index))
                }
            }
        })
    }

    getSelected(): unknown[] {
        if (!this.table) {
            return []
        }
        return Array.from(
            this.table.dom.querySelectorAll("input.entry-select[type=checkbox]")
        )
            .filter(box => (box as HTMLInputElement).checked)
            .map(box => (box as HTMLElement).dataset.id)
            .filter((id): id is string => id !== undefined)
    }

    update(data: Record<string, unknown>[] | unknown[][]): void {
        if (!this.table) {
            return
        }
        this.table.data.data = data as unknown as typeof this.table.data.data
        this.table.refresh()
        this.applyLastSort()
    }

    /**
     * Insert new rows at the end of the table.
     * Accepts the same `{data: [...rows]}` shape as simple-datatables.
     */
    insert({data}: {data: unknown[][]}): void {
        if (!this.table) {
            return
        }
        const newRows = data.map(row => ({
            cells: row.map(cell => {
                if (
                    cell &&
                    typeof cell === "object" &&
                    "data" in (cell as Record<string, unknown>)
                ) {
                    return cell as {data: unknown; text?: string}
                }
                return {
                    data: cell,
                    text: typeof cell === "string" ? cell : String(cell)
                }
            })
        }))
        this.table.data.data.push(
            ...(newRows as unknown as typeof this.table.data.data)
        )
        this.table.refresh()
        this.applyLastSort()
    }

    get rows(): {remove: (indices: number[]) => void} {
        return {
            remove: (indices: number[]) => {
                const table = this.table
                if (!table) {
                    return
                }
                const sorted = [...indices].sort((a, b) => b - a)
                sorted.forEach(index => {
                    table.data.data.splice(index, 1)
                })
                table.refresh()
                this.applyLastSort()
            }
        }
    }

    removeRows(ids: unknown[]): void {
        if (!this.table) {
            return
        }
        const idColumn = this.options.idColumn ?? 0
        this.table.data.data = this.table.data.data.filter(row => {
            const rowId = this.options.getId
                ? this.options.getId(
                      row as {cells: {data: unknown; text?: string}[]}
                  )
                : (row.cells[idColumn].text ?? row.cells[idColumn].data)
            return !ids.map(id => String(id)).includes(String(rowId))
        }) as unknown as typeof this.table.data.data
        this.table.refresh()
        this.applyLastSort()
    }

    applyLastSort(): void {
        if (!this.table) {
            return
        }
        const {column, dir} = this.lastSort
        if (column !== undefined && dir) {
            this.table.columns.sort(column, dir)
        }
    }

    search(term: string): void {
        if (!this.table) {
            return
        }
        this.table.search(term)
    }

    destroy(): void {
        this.sortControl?.element.remove()
        this.sortControl = undefined
        this.sortSelect = undefined
        if (this.dtBulk) {
            this.dtBulk.destroy()
            this.dtBulk = undefined
        }
        if (this.table) {
            this.table.destroy()
            this.table = undefined
        }
    }
}
